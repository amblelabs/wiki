import { z } from 'astro:content';

export const themeSchema = z.object({
  name: z.string(),
  primary: z.string(),
  background: z.string(),
  text: z.string(),
});

export type Theme = z.infer<typeof themeSchema>;

export const DEFAULT_THEME: Theme = {
  name: 'amble',
  primary: '#ad5602',
  background: '#452201',
  text: '#e67300',
};
