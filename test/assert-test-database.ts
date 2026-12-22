/** Os testes gravam e apagam dados: só rodam em um banco com "test" no nome. */
export function assertTestDatabase(url: string): void {
  const name = URL.parse(url)?.pathname.slice(1) ?? '';

  if (!name.includes('test')) {
    throw new Error(`O banco "${name}" não é de teste: o nome precisa conter "test".`);
  }
}
