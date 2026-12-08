import starlight from '@astrojs/starlight'
import { defineConfig } from 'astro/config'
import { Language } from '#config/languages.model.ts'
import { REPOSITORY_ALIAS } from '#config/repository.ts'
import { SITE } from '#config/site.ts'

export default defineConfig({
  base: SITE.base,
  integrations: [
    starlight({
      components: {
        Hero: './src/components/Hero.astro',
        SocialIcons: './src/components/SocialIcons.astro',
      },
      customCss: [
        '@fontsource-variable/space-grotesk',
        '@fontsource-variable/jetbrains-mono',
        './src/styles/theme.css',
      ],
      description: SITE.description,
      editLink: { baseUrl: SITE.editBase },
      head: [
        {
          attrs: {
            content: `${SITE.origin}${SITE.base}${SITE.socialImage.path}`,
            property: 'og:image',
          },
          tag: 'meta',
        },
        { attrs: { content: SITE.socialImage.alt, property: 'og:image:alt' }, tag: 'meta' },
      ],
      logo: { src: './src/assets/seal.svg' },
      sidebar: [
        { label: 'Getting started', items: [{ autogenerate: { directory: 'getting-started' } }] },
        {
          label: 'Guides',
          items: [
            'guides/sign-or-seal',
            'guides/purposes',
            'guides/expiry',
            'guides/keys-and-rotation',
            'guides/errors',
            'guides/constant-length',
            'guides/codecs',
            'guides/writing-a-codec',
          ],
        },
        {
          label: 'Concepts',
          items: [
            'concepts/how-it-works',
            'concepts/threat-model',
            'concepts/limits',
            'concepts/compared-with',
          ],
        },
        {
          label: 'Languages',
          items: Object.values(Language).map((language) => `languages/${language}`),
        },
        { label: 'Specification', items: ['specification', 'specification/vectors'] },
      ],
      social: [{ href: SITE.repository, icon: 'github', label: 'GitHub' }],
      title: SITE.title,
    }),
  ],
  site: SITE.origin,
  vite: { resolve: { alias: REPOSITORY_ALIAS } },
})
