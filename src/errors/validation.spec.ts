import { toDetails } from './validation.js';

describe('toDetails', () => {
  it('gera um item por regra quebrada', () => {
    const errors = [
      { property: 'name', constraints: { isString: 'must be a string', minLength: 'too short' } },
    ];

    expect(toDetails(errors)).toEqual([
      { path: 'name', message: 'must be a string' },
      { path: 'name', message: 'too short' },
    ]);
  });

  it('junta com ponto o caminho de campos aninhados', () => {
    const errors = [
      {
        property: 'items',
        children: [
          { property: '0', children: [{ property: 'n', constraints: { isInt: 'must be int' } }] },
        ],
      },
    ];

    expect(toDetails(errors)).toEqual([{ path: 'items.0.n', message: 'must be int' }]);
  });
});
