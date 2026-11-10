const { readAsset, findAsset } = require('./test_helper');
const fs = require('fs');
const assert = require('assert');

function verifyClickableCards() {
  console.log('Testing clickable stat cards in teacher_portal.html...');
  const html = readAsset('teacher_portal.html');

  // Verify elements exist
  assert(html.includes('id="cardClassQbStatTotal"'), 'Total questions card ID must exist');
  assert(html.includes('id="cardClassQbStatTopics"'), 'Topics card ID must exist');
  assert(html.includes('id="cardClassQbStatCoding"'), 'Coding card ID must exist');
  assert(html.includes('id="cardClassQbStatTheory"'), 'Theory card ID must exist');

  // Verify onclick handlers
  assert(html.includes("onclick=\"filterClassQbStatCard('all')\""), 'Card 1 must have onclick filterClassQbStatCard("all")');
  assert(html.includes("onclick=\"filterClassQbStatCard('topics')\""), 'Card 2 must have onclick filterClassQbStatCard("topics")');
  assert(html.includes("onclick=\"filterClassQbStatCard('coding')\""), 'Card 3 must have onclick filterClassQbStatCard("coding")');
  assert(html.includes("onclick=\"filterClassQbStatCard('theory')\""), 'Card 4 must have onclick filterClassQbStatCard("theory")');

  // Verify JS function exists
  assert(html.includes('function filterClassQbStatCard(filterType)'), 'filterClassQbStatCard function must be defined');

  // Verify CSS styles exist
  const css = readAsset('teacher_portal.css');
  assert(css.includes('.class-qb-stat-pill'), '.class-qb-stat-pill must be in teacher_portal.css');
  assert(css.includes('cursor: pointer'), 'Must have cursor: pointer');
  assert(css.includes('.class-qb-stat-pill:hover'), 'Must have hover effect');
  assert(css.includes('.class-qb-stat-pill.active'), 'Must have active effect');

  console.log('✅ ALL VERIFICATIONS PASSED: Stat cards are clickable and fully styled!');
}

verifyClickableCards();

