/** Para o que as regras do app garantem que existe: falha com uma mensagem em vez de seguir com `undefined`. */
export function must<T>(value: T, message = "Valor ausente."): NonNullable<T> {
  if (value === null || value === undefined) throw new Error(message);
  return value;
}
