import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveImageUrl } from '../src/utils/media.js';
import { renderSafeMarkdown, estimateReadingTimeMinutes } from '../src/utils/markdown.js';
import { filterAndSortPastEvents, renderPastEventsSection } from '../src/components/PastEventsSection.js';
import { getArticleSlugFromLocation, renderArticlesSection } from '../src/components/ArticlesSection.js';
import { renderSocialSection } from '../src/components/SocialSection.js';

test('resolveImageUrl converts Google Drive share links and preserves local/HTTPS paths while blocking javascript:', () => {
  assert.equal(
    resolveImageUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing'),
    'https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQrStUvWxYz&sz=w1600'
  );
  assert.equal(
    resolveImageUrl('https://drive.google.com/open?id=999XYZ_123', 800),
    'https://drive.google.com/thumbnail?id=999XYZ_123&sz=w800'
  );
  assert.equal(resolveImageUrl('./assets/poster-upcoming.jpg'), './assets/poster-upcoming.jpg');
  assert.equal(resolveImageUrl('javascript:alert(1)'), '');
});

test('renderSafeMarkdown renders Persian headings, lists, bold, links, and escapes raw HTML against XSS', () => {
  const md = '## عنوان\n\nمتن **مهم** و <script>alert(1)</script>\n\n- مورد اول\n- [لینک](https://example.com)';
  const html = renderSafeMarkdown(md);
  assert.ok(html.includes('<h3>عنوان</h3>'));
  assert.ok(html.includes('<strong>مهم</strong>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.equal(html.includes('<script>'), false);
  assert.ok(html.includes('<ul>'));
  assert.ok(html.includes('href="https://example.com"'));
  assert.ok(estimateReadingTimeMinutes(md) >= 1);
});

test('filterAndSortPastEvents searches by film title, guest, or topic and sorts newest to oldest', () => {
  const sample = [
    { id: 's12', sessionNumber: 12, filmTitle: 'خانه دوست کجاست؟', guestName: 'مریم بهرامی', topic: 'شنیدن صدای کودک', shamsiDate: '۲۷ آبان' },
    { id: 's14', sessionNumber: 14, filmTitle: 'خورشید', guestName: 'حمید کثیری', topic: 'نابرابری', shamsiDate: '۲۵ آذر' },
    { id: 's13', sessionNumber: 13, filmTitle: 'انجمن شاعران مرده', guestName: 'احمدرضا کاوه', topic: 'آموزش خلاقانه', shamsiDate: '۱۱ آذر' },
  ];

  const sortedNewest = filterAndSortPastEvents(sample, { sort: 'newest' });
  assert.deepEqual(sortedNewest.map((e) => e.id), ['s14', 's13', 's12']);

  const byGuest = filterAndSortPastEvents(sample, { query: 'کثیری' });
  assert.equal(byGuest.length, 1);
  assert.equal(byGuest[0].id, 's14');

  const sectionHtml = renderPastEventsSection(sample);
  assert.ok(sectionHtml.includes('برنامه‌های گذشته'));
  assert.ok(sectionHtml.includes('id="gallery-lightbox"'));
});

test('ArticlesSection renders category filters, reading time, and parses deep-link hash/query', () => {
  const articles = [
    {
      id: 'art-1',
      slug: 'collective-problems',
      title: 'مشکلات ما اغلب جمعی است، نه فردی!',
      author: 'احمدرضا کاوه',
      shamsiDate: '۱۸ آذر ۱۴۰۵',
      category: 'یادداشت',
      excerpt: 'چکیده یادداشت',
      contentMarkdown: '## تیتر\nمتن نمونه',
    },
  ];

  const html = renderArticlesSection(articles);
  assert.ok(html.includes('نوشته‌ها و یادداشت‌ها'));
  assert.ok(html.includes('data-article-category="یادداشت"'));
  assert.ok(html.includes('کپی لینک نوشته'));

  assert.equal(getArticleSlugFromLocation({ hash: '#article=collective-problems', search: '' }), 'collective-problems');
  assert.equal(getArticleSlugFromLocation({ hash: '', search: '?article=art-1' }), 'art-1');
});

test('SocialSection renders official channels dynamically without icons and with handles', () => {
  const html = renderSocialSection([
    { platform: 'اینستاگرام', handle: '@CinemaTarbiyat', url: 'https://instagram.com/CinemaTarbiyat', iconKey: 'instagram', order: 1 },
    { platform: 'بله', handle: '@CinemaTarbiyat', url: 'https://ble.ir/CinemaTarbiyat', iconKey: 'bale', order: 2 },
  ]);
  assert.ok(html.includes('فضای مجازی'));
  assert.ok(html.includes('اینستاگرام'));
  assert.ok(html.includes('بله'));
  assert.equal(html.includes('<svg'), false);
});
