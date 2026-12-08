# lacre · documentation site

The documentation site of lacre, built with [Astro](https://astro.build) and [Starlight](https://starlight.astro.build) and published at <https://gn0m0-dei.github.io/lacre/>.

## Working on it

From the repository root:

```sh
vp install
vp run -r build                 # astro check, then the static site in site/dist
vp run --filter ./site dev      # local preview
vp run -r test                  # the site's tests read site/dist, so build first
```

`vp check` type-checks the site's TypeScript against the content types that `astro check` generates in `site/.astro`, so run the build once before it on a fresh clone.

The site requires Node.js 22.23.4 or later, the minimum of Astro.
