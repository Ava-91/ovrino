export function isAuthorizedBearer(
  authorizationHeader: string | null,
  expectedToken: string | undefined,
): boolean {
  if (!expectedToken || !authorizationHeader) return false;
  const prefix = 'Bearer ';
  if (!authorizationHeader.startsWith(prefix)) return false;

  const supplied = authorizationHeader.slice(prefix.length);
  if (!supplied || supplied.length !== expectedToken.length) return false;

  let difference = 0;
  for (let index = 0; index < expectedToken.length; index += 1) {
    difference |= supplied.charCodeAt(index) ^ expectedToken.charCodeAt(index);
  }
  return difference === 0;
}
