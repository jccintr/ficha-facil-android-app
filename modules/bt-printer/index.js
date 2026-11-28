import { requireOptionalNativeModule } from 'expo';

/**
 * Módulo nativo da impressora (só Android, só em development build).
 * Fica `null` no Expo Go e na web — o app cai no modo de impressão simulada.
 */
export default requireOptionalNativeModule('BtPrinter');
