/** Direcciones: 0=Este 1=Sur 2=Oeste 3=Norte (sentido horario). */
export const DX = [1, 0, -1, 0];
export const DY = [0, 1, 0, -1];
export const opp = (d: number) => (d + 2) & 3;

const OFF = 1 << 20;
const MUL = 1 << 21;
/** Clave numérica única de una casilla (coordenadas entre -1.048.576 y 1.048.575). */
export const cellKey = (x: number, y: number) => (x + OFF) * MUL + (y + OFF);

/** Gira una casilla local de un edificio cuadrado de lado `size`, `rot` cuartos de vuelta horarios. */
export function rotCell(x: number, y: number, size: number, rot: number): [number, number] {
  for (let i = 0; i < (rot & 3); i++) [x, y] = [size - 1 - y, x];
  return [x, y];
}
