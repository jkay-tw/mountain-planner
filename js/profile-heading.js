const escapeText = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function renderProfileHeading({title, summary, note, color, baseline}) {
  return `<g class="profile-heading">
    <rect x="12" y="${baseline - 18}" width="5" height="32" rx="2" fill="${color}"/>
    <text x="26" y="${baseline}" font-size="16" font-weight="700" fill="#243d35">${escapeText(title)}</text>
    <text x="26" y="${baseline + 20}" font-size="13" font-weight="700" fill="#182f28">${escapeText(summary)}</text>
    <text x="26" y="${baseline + 36}" font-size="11" fill="#53665a">${escapeText(note)}</text>
  </g>`;
}
