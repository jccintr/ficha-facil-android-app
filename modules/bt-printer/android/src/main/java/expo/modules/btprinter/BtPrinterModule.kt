package expo.modules.btprinter

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.util.UUID

/** Serial Port Profile: o perfil que as impressoras térmicas Bluetooth Classic usam. */
private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

/** Envia em pedaços para não estourar o buffer das impressoras mais simples. */
private const val CHUNK_SIZE = 512
private const val CHUNK_DELAY_MS = 8L

/**
 * Impressora térmica Bluetooth Classic (ESC/POS). O JavaScript monta os bytes; este módulo só
 * lista as impressoras pareadas no Android, conecta e envia.
 */
@SuppressLint("MissingPermission") // a permissão é conferida em checkPermission()
class BtPrinterModule : Module() {
  private var socket: BluetoothSocket? = null
  private var connectedAddress: String? = null
  private val lock = Any()

  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("ERR_NO_CONTEXT", "Contexto Android indisponível", null)

  private fun adapter(): BluetoothAdapter {
    val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager?
    return manager?.adapter ?: throw CodedException("ERR_NO_BLUETOOTH", "Este aparelho não tem Bluetooth", null)
  }

  private fun hasPermission(): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
      context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED

  private fun checkPermission() {
    if (!hasPermission()) throw CodedException("ERR_PERMISSION", "Permissão de Bluetooth não concedida", null)
  }

  private fun checkEnabled() {
    if (!adapter().isEnabled) throw CodedException("ERR_BLUETOOTH_OFF", "O Bluetooth está desligado", null)
  }

  private fun closeSocket() {
    synchronized(lock) {
      try {
        socket?.close()
      } catch (_: IOException) {
      }
      socket = null
      connectedAddress = null
    }
  }

  private fun openSocket(address: String): BluetoothSocket {
    val device = adapter().getRemoteDevice(address)
    val secure = device.createRfcommSocketToServiceRecord(SPP_UUID)
    try {
      secure.connect()
      return secure
    } catch (first: IOException) {
      try {
        secure.close()
      } catch (_: IOException) {
      }
      // algumas impressoras baratas só aceitam a conexão sem criptografia
      val insecure = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID)
      try {
        insecure.connect()
        return insecure
      } catch (second: IOException) {
        try {
          insecure.close()
        } catch (_: IOException) {
        }
        throw CodedException("ERR_CONNECT", "Não foi possível conectar à impressora: ${second.message ?: first.message}", second)
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("BtPrinter")

    AsyncFunction("hasPermission") { hasPermission() }

    AsyncFunction("isEnabled") { adapter().isEnabled }

    /** Impressoras já pareadas nas configurações de Bluetooth do Android: [{ name, address }]. */
    AsyncFunction("listBonded") {
      checkPermission()
      checkEnabled()
      adapter().bondedDevices.map { mapOf("name" to (it.name ?: it.address), "address" to it.address) }
    }

    AsyncFunction("connect") { address: String ->
      checkPermission()
      checkEnabled()
      synchronized(lock) {
        val current = socket
        if (current == null || !current.isConnected || connectedAddress != address) {
          closeSocket()
          socket = openSocket(address)
          connectedAddress = address
        }
      }
      true
    }

    /** Envia os bytes (em base64) para a impressora conectada. */
    AsyncFunction("write") { base64: String ->
      val bytes = Base64.decode(base64, Base64.DEFAULT)
      synchronized(lock) {
        val s = socket ?: throw CodedException("ERR_NOT_CONNECTED", "Impressora não conectada", null)
        try {
          val out = s.outputStream
          var offset = 0
          while (offset < bytes.size) {
            val len = minOf(CHUNK_SIZE, bytes.size - offset)
            out.write(bytes, offset, len)
            out.flush()
            offset += len
            if (offset < bytes.size) Thread.sleep(CHUNK_DELAY_MS)
          }
        } catch (e: IOException) {
          closeSocket()
          throw CodedException("ERR_WRITE", "Falha ao enviar para a impressora: ${e.message}", e)
        }
      }
      bytes.size
    }

    AsyncFunction("isConnected") { socket?.isConnected == true }

    AsyncFunction("disconnect") { closeSocket() }

    OnDestroy { closeSocket() }
  }
}
