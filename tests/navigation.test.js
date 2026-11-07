const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getSections, getBlocks, toEditorIndex } = require('../src/script-navigation');

test('headings inside multiline paragraphs retain exact source offsets and shared ordinal IDs', () => {
  const text = '# Inicio\nPrimera línea\nsegunda línea\n## Medio\nTexto\n### Final\nFin';
  const sections = getSections(text);
  const blocks = getBlocks(text);
  assert.deepEqual(sections.map(s => s.title), ['Inicio', 'Medio', 'Final']);
  assert.deepEqual(blocks.filter(b => Number.isInteger(b.sectionIndex)).map(b => [b.sectionIndex, b.start]), sections.map(s => [s.index, s.sourceIndex]));
  assert.equal(blocks[1].text, 'Primera línea\nsegunda línea');
  for (const section of sections) assert.match(text.slice(section.sourceIndex, section.sourceEnd), /^#{1,3} /);
});

test('blank, invalid and empty headings never invent destinations; repeated titles remain distinct', () => {
  assert.deepEqual(getSections(''), []);
  assert.deepEqual(getBlocks('\n \t\n'), []);
  const text = '# \n##\n#### Fuera\n    # Indentado\n# Igual\n## Igual';
  assert.deepEqual(getSections(text).map(s => [s.index, s.title]), [[0, 'Igual'], [1, 'Igual']]);
  assert.equal(getBlocks(text).filter(b => Number.isInteger(b.sectionIndex)).length, 2);
});

test('CRLF, BOM, indentation and trailing blank lines preserve original UTF-16 coordinates', () => {
  const text = '\uFEFF# Inicio\r\n\r\nLínea 😀\r\n  ## Medio\r\ntexto\r\n\r\n### Fin\r\n';
  const sections = getSections(text);
  assert.deepEqual(sections.map(s => s.sourceIndex), [1, text.indexOf('  ##'), text.indexOf('###')]);
  assert.equal(getBlocks(text).filter(b => Number.isInteger(b.sectionIndex)).length, 3);
  assert.equal(getBlocks(text).find(b => b.text === 'Línea 😀').start, text.indexOf('Línea'));
});

test('consecutive cues and highlights remain intact; sections bound their own blocks', () => {
  const text = '# Inicio\n[CAM: 1]\n[CAM: 2]\n==resalte==\n## [CAM: 3]\n### Final\ntexto';
  const blocks = getBlocks(text);
  assert.equal(blocks[1].text, '[CAM: 1]\n[CAM: 2]\n==resalte==');
  assert.deepEqual(blocks.filter(b => Number.isInteger(b.sectionIndex)).map(b => b.text), ['Inicio', '[CAM: 3]', 'Final']);
  assert.equal(text, '# Inicio\n[CAM: 1]\n[CAM: 2]\n==resalte==\n## [CAM: 3]\n### Final\ntexto');
});


test('session CRLF source coordinates map to textarea LF offsets without changing content', () => {
  const text = '\uFEFF# Inicio\r\nLínea\r\n## Medio';
  const section = getSections(text)[1];
  assert.equal(toEditorIndex(text, section.sourceIndex), text.replace(/\r\n/g, '\n').indexOf('##'));
  assert.equal(getSections(text)[0].sourceIndex, 1);
  assert.equal(toEditorIndex(text, section.sourceIndex, text), section.sourceIndex);
});
