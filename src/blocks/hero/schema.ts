import type { TinaField } from 'tinacms'

/** The Hero page part's page-level fields, in their original order. */
export const fields: TinaField[] = [
    // The visible h1, separate from `title`. These often differ:
    // "Plumbing" in the nav, "Plumbing Services in <suburb>"
    // as the heading. Conflating them would lose the local-search wording.
    /**
     * Rich text, not a string, so an editor can embolden part of the heading —
     * the h1 sets one arbitrary substring in the bold face and the rest in
     * the light one, and which part varies per page ("<b>Blocked
     * Drains</b> in <suburb>", but "Your Experienced & Trusted <b>PLUMBER
     * in <suburb></b>" on the home page), so it cannot be derived.
     *
     * The toolbar is cut to bold alone: anything else — headings, lists,
     * images — is nonsense inside an h1, and offering it invites an owner to
     * break their own page title.
     */
    {
      type: 'rich-text',
      name: 'heading',
      label: 'Heading on the page',
      description: 'Select words and press Cmd/Ctrl+B to set them in the bold face.',
      overrides: { toolbar: ['bold'] },
    },
    /* Body copy, so rich text — hero paragraphs can link out. */
    { type: 'rich-text', name: 'intro', label: 'Introduction' },
    { type: 'image', name: 'heroImage', label: 'Main image' },
    /**
     * The hero is the height of the screen, so on a wide screen it crops the
     * photo; this says which edge stays in view.
     */
    {
      type: 'string',
      name: 'heroImageAnchor',
      label: 'Main image: part to keep in view',
      description: 'On wide screens the photo is cropped. Top suits most photos.',
      options: [
        { value: 'top', label: 'Top' },
        { value: 'centre', label: 'Middle' },
        { value: 'bottom', label: 'Bottom' },
      ],
    },
    {
      type: 'string',
      name: 'heroImageAlt',
      label: 'Main image description',
      description: 'What the photo shows, for screen readers. Leave empty if it is purely decorative.',
    },
    /**
     * A small logo beside the booking button — e.g. a supplier's
     * "accredited provider" mark. An image, not
     * text: it is a provider's accreditation mark, not our wording.
     */
    { type: 'image', name: 'heroBadge', label: 'Badge beside the booking button (optional)' },
    /** For pages with no booking buttons, e.g. privacy, terms and disclaimer. */
    { type: 'boolean', name: 'heroHideActions', label: 'Hide the booking buttons at the top' },
    {
      type: 'string',
      name: 'heroBadgeAlt',
      label: 'Badge description',
      description: 'The words on the badge, for screen readers.',
    },
]
