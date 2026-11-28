import bcrypt from 'bcryptjs';

/** Confere o PIN contra o hash que veio no catálogo (funciona offline). */
export const verificarPin = (pin, hash) => bcrypt.compare(pin, hash);
