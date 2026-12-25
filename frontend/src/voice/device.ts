/** Que aparelho é este e quanta voz ele aguenta. O porquê dos números está em docs/VOZ.md, "Celular fraco". */

type UserAgentData = { mobile?: boolean; brands?: { brand: string }[] };
type BrowserNavigator = Navigator & { userAgentData?: UserAgentData; deviceMemory?: number };

/** O que o navegador conta. Só o Chrome diz a memória (em GB, arredondada para baixo); o Safari não diz nada. */
export interface DeviceFacts { userAgent: string; platform: string; touchPoints: number; mobile?: boolean; memoryGb?: number; screenWidth: number }

const facts = (): DeviceFacts => {
  const { userAgent, platform, maxTouchPoints, userAgentData, deviceMemory } = navigator as BrowserNavigator;
  return { userAgent, platform, touchPoints: maxTouchPoints, mobile: userAgentData?.mobile, memoryGb: deviceMemory, screenWidth: Math.min(screen.width, screen.height) };
};

export const isMobile = ({ mobile, userAgent, platform, touchPoints }: DeviceFacts): boolean =>
  mobile ?? (/Android|iPhone|iPad|iPod/i.test(userAgent) || (touchPoints > 1 && /Mac/.test(platform)));

const STRONG_ANDROID_GB = 8;
/** Largura, em pontos, dos iPhones com 6 GB ou mais: do 14 Pro em diante e os grandes desde o 12 Pro Max. A 414 é a do XR e do 11, de 3 e 4 GB. */
const STRONG_IPHONE_WIDTH = 393, OLD_LARGE_IPHONE_WIDTH = 414;

/** Celular ou tablet com pouca memória. Na dúvida é fraco: melhor uma voz mais simples do que a página fechar sozinha. */
export function isLight(device: DeviceFacts): boolean {
  if (!isMobile(device)) return false;
  if (/iPhone/i.test(device.userAgent)) return device.screenWidth < STRONG_IPHONE_WIDTH || device.screenWidth === OLD_LARGE_IPHONE_WIDTH;
  return (device.memoryGb ?? 0) < STRONG_ANDROID_GB;
}

export const isMobileDevice = (): boolean => isMobile(facts());
export const isLightDevice = (): boolean => isLight(facts());
export const isChromium = (): boolean => !!(navigator as BrowserNavigator).userAgentData?.brands?.some(({ brand }) => /Chromium/i.test(brand));
