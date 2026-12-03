/** The two node:crypto functions src/server uses, backed by Web Crypto. */
function randomInt(max: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max; // rejection sampling: no modulo bias
  do globalThis.crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}
const randomUUID = () => globalThis.crypto.randomUUID();
const nodeCrypto = { randomInt, randomUUID };
export default nodeCrypto;
export { randomInt, randomUUID };
