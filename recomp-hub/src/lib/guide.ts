// The user guide (docs/user-guide.html, English and Portuguese with a Day/Night toggle) ships inside
// the app: Settings › About opens it in the app (it works offline) and can save a copy as a file.
// It loads only when asked for (its own small file in the build).

export const GUIDE_FILE = 'RecompHub-User-Guide.html';

/**
 * The guide's HTML in the chosen language. In the app (`mode` day or night) it follows the app's
 * language and display; a saved copy (`mode` auto) follows the system and remembers its own toggles.
 */
export async function loadGuide(lang: 'en' | 'pt', mode: 'day' | 'night' | 'auto'): Promise<string> {
  const html = (await import('../../docs/user-guide.html?raw')).default as string;
  const app = mode === 'auto' ? '' : ' data-app="1"';
  return html.replace('<html lang="en" data-lang="en" data-mode="auto">', `<html lang="${lang === 'pt' ? 'pt-PT' : 'en'}" data-lang="${lang}" data-mode="${mode}"${app}>`);
}
