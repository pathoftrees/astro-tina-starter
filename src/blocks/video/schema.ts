import type { Template } from 'tinacms'
import { toneField, waveField, softEdgesField, proseField, labelText, headingField } from '../core/fields'

/**
 * A YouTube video beside a heading. Click-to-play:
 * the page shows a still frame we serve ourselves, and nothing loads from
 * Google until a visitor presses play. Then the youtube-nocookie player
 * replaces the frame. With JavaScript off, the frame links to the video on
 * YouTube. The frame's own shape sets the player's, so a portrait Short and a
 * landscape video both fit.
 */
export const template: Template = {
  name: 'video',
  label: 'Video',
  ui: { itemProps: (item) => ({ label: labelText(item?.heading, 'Video') }) },
  fields: [
    headingField(),
    proseField('body', 'Text (optional)'),
    {
      type: 'string',
      name: 'videoUrl',
      label: 'YouTube link',
      description: 'Paste the link from YouTube — a watch, Shorts, youtu.be or embed link all work.',
    },
    { type: 'image', name: 'poster', label: 'Still frame', description: 'Shown until someone presses play. Use the same shape as the video.' },
    { type: 'string', name: 'videoTitle', label: 'Video title', description: 'Read to screen-reader users on the play button, e.g. "How to use your whitening kit".' },
    toneField,
    waveField,
    softEdgesField,
  ],
}
