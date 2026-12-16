// Render a small, escaped Markdown subset for both chat views.
window.renderQuizMarkdown = function (text) {
  const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const inline = s => escape(s)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const rows = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(s => s.trim());
  const html = [];
  let list = '';
  function close() {
    if (list) html.push('</' + list + '>');
    list = '';
  }
  for (let i = 0; i < rows.length; i++) {
    const line = rows[i].trim();
    if (/^```/.test(line)) {
      close();
      const code = [];
      while (++i < rows.length && !rows[i].trim().startsWith('```')) code.push(rows[i]);
      html.push('<pre><code>' + escape(code.join('\n')) + '</code></pre>');
      continue;
    }
    if (line.includes('|') && rows[i+1]?.includes('|') &&
        cells(rows[i+1]).every(s => /^:?-{2,}:?$/.test(s))) {
      close();
      const row = (s, tag) => '<tr>' + cells(s).map(c => '<'+tag+'>'+inline(c)+'</'+tag+'>').join('') + '</tr>';
      html.push('<div class="ai-table"><table><thead>', row(line, 'th'), '</thead><tbody>');
      i++;
      while (rows[i+1]?.includes('|')) html.push(row(rows[++i], 'td'));
      html.push('</tbody></table></div>');
      continue;
    }
    const item = line.match(/^([-*•]|\d+[.)])\s+(.+)/);
    if (item) {
      const tag = /^\d/.test(item[1]) ? 'ol' : 'ul';
      if (list !== tag) { close(); list = tag; html.push('<'+tag+'>'); }
      html.push('<li>' + inline(item[2]) + '</li>');
    } else {
      close();
      if (!line || /^---+$/.test(line)) continue;
      const title = line.match(/^#{1,6}\s+(.+)/);
      html.push('<p>' + (title ? '<strong>'+inline(title[1])+'</strong>' : inline(line)) + '</p>');
    }
  }
  close();
  return html.join('');
};
