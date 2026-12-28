/**
 * Back when there is somewhere to go back to; otherwise (opened from a link,
 * reloaded, installed app relaunched) go to a sensible parent instead of
 * leaving a dead button.
 */
export function safeBack(
  router: { canGoBack: () => boolean; back: () => void; replace: (href: never) => void },
  fallback: string,
): void {
  if (router.canGoBack()) router.back()
  else router.replace(fallback as never)
}
