export const BUILT_SITE = new URL('../dist/', import.meta.url)

export const HOME_PAGE = new URL('index.html', BUILT_SITE)

export const BUILD_FIRST = 'site/dist is missing: run vp run -r build first'

export const TEXT_ENCODING = 'utf8'
