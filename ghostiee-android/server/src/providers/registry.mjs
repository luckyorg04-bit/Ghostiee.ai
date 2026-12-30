/** Provider adapters are deliberately isolated from the mobile client.
 * Add vendor-specific implementations here during API integration.
 */
export const providerRegistry = {
  chat: null,
  image: null,
  video: null,
  research: null,
  voice: null,
};

export function getProviderStatus() {
  return Object.fromEntries(Object.entries(providerRegistry).map(([key, value]) => [key, Boolean(value)]));
}
