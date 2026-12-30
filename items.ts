/** Materiales y productos. Añadir un material = añadir una fila aquí (y su sprite en art-items.ts). */
export type ItemId =
  | 'madera' | 'piedra' | 'mineral_hierro' | 'mineral_cobre' | 'carbon' | 'arena' | 'cristal_arcano'
  | 'tablon' | 'bloque' | 'lingote_hierro' | 'lingote_cobre' | 'carbon_vegetal' | 'vidrio' | 'ladrillo'
  | 'engranaje' | 'placa' | 'eje' | 'bobina' | 'clavo' | 'herramienta' | 'componente' | 'viga' | 'escudo' | 'nucleo_mecanico'
  | 'hierro_runico' | 'componente_grabado' | 'mecanismo_encantado'
  | 'esencia' | 'cristal_refinado' | 'compuesto_alquimico' | 'nucleo_arcano';

export interface ItemDef { id: ItemId; name: string; level: number; price: number }

const I = (id: ItemId, name: string, level: number, price: number): ItemDef => ({ id, name, level, price });

export const ITEMS: ItemDef[] = [
  I('madera', 'Madera', 1, 1),
  I('piedra', 'Piedra', 1, 1),
  I('mineral_hierro', 'Mineral de hierro', 1, 2),
  I('mineral_cobre', 'Mineral de cobre', 1, 2),
  I('carbon', 'Carbón', 1, 2),
  I('tablon', 'Tablón', 2, 1),
  I('bloque', 'Bloque de piedra', 2, 2),
  I('arena', 'Arena', 2, 1),
  I('carbon_vegetal', 'Carbón vegetal', 2, 2),
  I('lingote_hierro', 'Lingote de hierro', 2, 4),
  I('lingote_cobre', 'Lingote de cobre', 2, 4),
  I('vidrio', 'Vidrio', 2, 3),
  I('ladrillo', 'Ladrillo', 2, 2),
  I('clavo', 'Clavos', 3, 1),
  I('placa', 'Placa metálica', 3, 7),
  I('engranaje', 'Engranaje', 3, 6),
  I('eje', 'Eje', 3, 7),
  I('bobina', 'Bobina de cobre', 3, 8),
  I('herramienta', 'Herramienta', 3, 12),
  I('viga', 'Viga reforzada', 3, 13),
  I('escudo', 'Escudo', 3, 16),
  I('componente', 'Componente mecánico', 3, 22),
  I('nucleo_mecanico', 'Núcleo mecánico', 3, 100),
  I('cristal_arcano', 'Cristal arcano', 4, 6),
  I('hierro_runico', 'Hierro rúnico', 4, 13),
  I('componente_grabado', 'Componente grabado', 4, 46),
  I('mecanismo_encantado', 'Mecanismo encantado', 4, 98),
  I('esencia', 'Esencia mágica', 5, 11),
  I('cristal_refinado', 'Cristal refinado', 5, 13),
  I('compuesto_alquimico', 'Compuesto alquímico', 5, 18),
  I('nucleo_arcano', 'Núcleo arcano básico', 5, 350),
];

export const ITEM = Object.fromEntries(ITEMS.map(i => [i.id, i])) as Record<ItemId, ItemDef>;
export type Stock = Partial<Record<ItemId, number>>;
