export type ViewListener = (
  entries: readonly Pick<IntersectionObserverEntry, 'isIntersecting'>[],
) => void
