// Three open-licence (SIL OFL) fonts with Arabic + Latin glyphs, bundled so the app works offline.
import '@fontsource/cairo/arabic-800.css'
import '@fontsource/cairo/latin-800.css'
import '@fontsource/tajawal/arabic-800.css'
import '@fontsource/tajawal/latin-800.css'
import '@fontsource/almarai/arabic-800.css'
import '@fontsource/almarai/latin-800.css'

export const FONTS = ['Cairo', 'Tajawal', 'Almarai'] as const
export type FontName = (typeof FONTS)[number]

let loading: Promise<void> | null = null

/** Canvas does not trigger font downloads by itself, so load every face up front. */
export function ensureFonts(): Promise<void> {
  loading ??= Promise.all(
    FONTS.flatMap((font) => [
      document.fonts.load(`800 40px "${font}"`, 'Abc'),
      document.fonts.load(`800 40px "${font}"`, 'أبجد'),
    ]),
  )
    .then(() => undefined)
    .catch(() => undefined)
  return loading
}
