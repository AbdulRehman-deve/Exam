// ============================================================================
// Nigraan — Institutional Question Bank Routes (Normalized & Scaled Architecture)
// ============================================================================
const express = require('express');
const router = express.Router();
const QuestionBank = require('../models/QuestionBank');
const Topic = require('../models/Topic');
const Lab = require('../models/Lab');
const Quiz = require('../models/Quiz');
const { escapeRegExp, validateString, parsePagination } = require('../utils/security');

// ── Canonical Topic Taxonomy ─────────────────────────────────────────────────
const CANONICAL_TOPICS = [
  { course_code: 'CS-301', name: 'Arrays & Pointers', slug: 'arrays-pointers', order: 1, regex: /array|vector|pointer|dynamic memory|malloc|calloc|free|new\s*\[|delete\s*\[/i },
  { course_code: 'CS-301', name: 'Linked Lists', slug: 'linked-lists', order: 2, regex: /linked\s*list|doubly|singly|circular|node\s*\*|head\s*->|floyd/i },
  { course_code: 'CS-301', name: 'Stacks & Queues', slug: 'stacks-queues', order: 3, regex: /stack|queue|deque|lifo|fifo|infix|postfix|parenthes|balance/i },
  { course_code: 'CS-301', name: 'Trees & BST', slug: 'trees-bst', order: 4, regex: /tree|bst|binary search tree|avl|traversal|inorder|preorder|postorder/i },
  { course_code: 'CS-301', name: 'Graphs & Networks', slug: 'graphs-networks', order: 5, regex: /graph|bfs|dfs|dijkstra|adjacency|kruskal|prim/i },
  { course_code: 'CS-301', name: 'Searching & Sorting', slug: 'searching-sorting', order: 6, regex: /sort|search|bubble|quick|merge|binary search|linear search|heap/i },
  { course_code: 'CS-301', name: 'Recursion & Backtracking', slug: 'recursion-backtracking', order: 7, regex: /recursion|recursive|fibonacci|factorial|backtrack|n-queens/i },
  { course_code: 'CS-201', name: 'OOP & Classes', slug: 'oop-classes', order: 1, regex: /class|object|constructor|destructor|operator|overload|inherit|polymorph|encapsulat|friend/i },
  { course_code: 'CS-201', name: 'Operator Overloading', slug: 'operator-overloading', order: 2, regex: /operator\s*[+\-*\/=><]|stream operator|operator<<|operator>>/i },
  { course_code: 'CS-201', name: 'Inheritance & Polymorphism', slug: 'inheritance-polymorphism', order: 3, regex: /inherit|base class|derived class|virtual function|abstract class|polymorph/i },
  { course_code: 'CS-201', name: 'Templates & STL', slug: 'templates-stl', order: 4, regex: /template\s*<|stl|vector|map|iterator/i }
];

// Helper: Normalize & Detect educational topic against canonical taxonomy
function detectTopic(q, courseCode = 'CS-301') {
  if (q.topic && q.topic.trim()) {
    const raw = q.topic.trim();
    if (raw !== 'General' && raw !== 'General Concepts' && raw !== 'General Topics') {
      // Check if matches canonical name ignoring case
      const match = CANONICAL_TOPICS.find(t => t.name.toLowerCase() === raw.toLowerCase() || t.slug === raw.toLowerCase());
      if (match) return match.name;
      return raw;
    }
  }

  const text = `${q.title || ''} ${q.statement || ''} ${q.question || ''} ${q.hints || ''}`;
  for (const t of CANONICAL_TOPICS) {
    if (t.regex.test(text)) return t.name;
  }
  return 'General Topics';
}

// ── GET /api/question-bank — Scaled & Indexed Question Search with Pagination ──
router.get('/', async (req, res) => {
  try {
    const { course_code, class_section, topic, type, search, page, limit, summary } = req.query || {};
    const filter = {};

    // 1. Normalized Course & Class Filtering (leveraging compound b-tree indexes)
    if (course_code && course_code !== 'all') {
      const codeClean = course_code.trim();
      filter.course_code = new RegExp('^' + codeClean.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'), 'i');
    }
    if (class_section && class_section !== 'all') {
      const classClean = class_section.trim();
      filter.class_section = new RegExp('^' + classClean.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '$', 'i');
    }
    if (topic && topic !== 'all') {
      filter.topic = topic.trim();
    }
    if (type && type !== 'all') {
      filter.type = type.trim();
    }

    // 2. High-Performance Text Index Matching with Regex Fallback
    if (search && search.trim()) {
      const qClean = search.trim();
      // Try MongoDB text search first for $O(1)$ inverted index lookup
      filter.$text = { $search: qClean };
    }

    // 3. No automatic random seeding or harvesting. Only user-added questions are stored.

    // 4. Projection & Memory Optimization: Lean Queries
    const projection = {};
    if (summary === 'true' || summary === '1') {
      // Exclude heavy starter_code to conserve payload memory
      projection.starter_code = 0;
    }

    // 5. Pagination & Scaling Limits (prevents unbounded memory consumption)
    const isAll = limit === 'all' || limit === '0';
    const limitNum = isAll ? 0 : Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const skipNum = isAll ? 0 : (pageNum - 1) * limitNum;

    let query = QuestionBank.find(filter, projection).lean();

    if (filter.$text) {
      query = query.sort({ score: { $meta: 'textScore' }, topic: 1 });
    } else {
      query = query.sort({ topic: 1, created_at: -1 });
    }

    if (!isAll && limitNum > 0) {
      query = query.skip(skipNum).limit(limitNum);
    }

    let items;
    try {
      items = await query.exec();
    } catch (idxErr) {
      // Fallback if text index is still building or search term is short
      if (filter.$text) {
        delete filter.$text;
        const qRegex = new RegExp(escapeRegExp(search.trim().slice(0, 120)), 'i');
        filter.$or = [
          { title: qRegex },
          { statement: qRegex },
          { topic: qRegex },
          { hints: qRegex }
        ];
        items = await QuestionBank.find(filter, projection).sort({ topic: 1, created_at: -1 }).lean();
      } else {
        throw idxErr;
      }
    }

    // Filter count matching criteria
    const filteredTotal = await QuestionBank.countDocuments(filter);

    // 6. Distinct topics for current filter context
    const topicFilter = {};
    if (filter.course_code) topicFilter.course_code = filter.course_code;
    if (filter.class_section) topicFilter.class_section = filter.class_section;
    const topics = await QuestionBank.distinct('topic', topicFilter);

    return res.json({
      success: true,
      total: filteredTotal,
      page: pageNum,
      limit: isAll ? filteredTotal : limitNum,
      total_pages: isAll || limitNum === 0 ? 1 : Math.ceil(filteredTotal / limitNum),
      topics: topics.filter(Boolean).sort(),
      questions: items.map(i => {
        i.id = i.id || (i._id ? i._id.toString() : '');
        return i;
      })
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/question-bank/topics — Normalized Taxonomy & Question Counts ─────
router.get('/topics', async (req, res) => {
  try {
    const { course_code, class_section } = req.query || {};
    const filter = {};
    if (course_code && course_code !== 'all') filter.course_code = course_code.trim().toUpperCase();
    if (class_section && class_section !== 'all') filter.class_section = class_section.trim().toUpperCase();

    // Aggregation pipeline to get topics and their question counts in one query
    const topicStats = await QuestionBank.aggregate([
      { $match: filter },
      { $group: { _id: '$topic', count: { $sum: 1 }, codingCount: { $sum: { $cond: [{ $eq: ['$type', 'coding'] }, 1, 0] } } } },
      { $sort: { _id: 1 } }
    ]);

    const topics = topicStats.map(t => ({
      name: t._id || 'General Topics',
      count: t.count,
      coding_count: t.codingCount
    }));

    return res.json({
      success: true,
      total_topics: topics.length,
      topics: topics.map(t => t.name),
      topic_details: topics
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/question-bank/save — Add or Update Question with Deduplication ──
router.post('/save', async (req, res) => {
  try {
    const qData = req.body || {};
    let qId = qData.id ? String(qData.id).trim() : null;
    const isNew = !qId;
    if (isNew) {
      qId = `QB-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
    }

    const statement = (qData.statement || qData.question || '').trim();
    if (!statement) {
      return res.status(400).json({ success: false, message: 'Question statement is required.' });
    }

    const courseCode = (qData.course_code || 'CS-301').trim().toUpperCase();
    const classSection = (qData.class_section || 'BSCS-4A').trim().toUpperCase();
    const topic = detectTopic(qData, courseCode);
    const marks = qData.marks !== undefined && qData.marks !== null && qData.marks !== ''
      ? Math.max(0, Math.min(parseInt(qData.marks, 10) || 0, 100))
      : 10;

    // Generate content fingerprint for deduplication
    const normStatement = statement.replace(/\s+/g, ' ');
    const contentHash = QuestionBank.generateContentHash(courseCode, classSection, normStatement.toLowerCase());

    // Prevent adding repeated/duplicate questions in the Question Bank
    const duplicateExisting = await QuestionBank.findOne({
      id: { $ne: qId },
      $or: [
        { content_hash: contentHash },
        {
          course_code: courseCode,
          class_section: classSection,
          statement: new RegExp(`^${normStatement.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i')
        }
      ]
    });
    if (duplicateExisting) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        error_code: 'DUPLICATE_QUESTION',
        message: 'This question already exists in the Question Bank and cannot be added again.',
        existing_question: duplicateExisting.toClient ? duplicateExisting.toClient() : duplicateExisting
      });
    }

    // Normalize options for MCQs: filter out empty strings and trim
    const cleanOptions = Array.isArray(qData.options)
      ? qData.options.map(opt => String(opt || '').trim()).filter(Boolean)
      : [];

    const payload = {
      id: qId,
      course_code: courseCode,
      class_section: classSection,
      subject_id: (qData.subject_id || '').trim(),
      subject_name: (qData.subject_name || '').trim(),
      teacher_id: (qData.teacher_id || '').trim(),
      teacher_name: (qData.teacher_name || 'Faculty Instructor').trim(),
      topic: topic,
      title: (qData.title || `Task on ${topic}`).trim(),
      type: qData.type || 'coding',
      statement: statement,
      marks: marks,
      starter_code: qData.starter_code || '',
      options: cleanOptions,
      correct_index: Math.max(0, parseInt(qData.correct_index, 10) || 0),
      hints: (qData.hints || '').trim(),
      source: qData.source || 'manual',
      source_id: (qData.source_id || '').toString(),
      content_hash: contentHash
    };

    const saved = await QuestionBank.findOneAndUpdate(
      { id: qId },
      { $set: payload },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.json({
      success: true,
      message: isNew ? 'Question added to Question Bank!' : 'Question updated in Question Bank!',
      question: saved.toClient ? saved.toClient() : saved
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/question-bank/delete — Remove question from Bank ───────────────
router.post('/delete', async (req, res) => {
  try {
    const qId = (req.body?.id || req.body?.question_id || '').toString().trim();
    if (!qId) {
      return res.status(400).json({ success: false, message: 'Question ID is required.' });
    }

    const deleted = await QuestionBank.findOneAndDelete({
      $or: [{ id: qId }, { _id: qId.match(/^[0-9a-fA-F]{24}$/) ? qId : null }]
    });

    return res.json({
      success: true,
      message: 'Question removed from Question Bank!',
      deleted: !!deleted
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── Auto-Sync Function with Content Hash Deduplication ────────────────────────
async function syncQuestionToBankDirect({ question, course_code, class_section, subject_name, teacher_name, source, source_id }) {
  if (!question) return;
  const statement = (question.statement || question.question || '').trim();
  if (!statement) return;

  const courseCode = (course_code || 'CS-301').trim().toUpperCase();
  const classSection = (class_section || 'BSCS-4A').trim().toUpperCase();
  const topic = detectTopic(question, courseCode);
  const contentHash = QuestionBank.generateContentHash(courseCode, classSection, statement);

  // Clean MCQ options
  const cleanOptions = Array.isArray(question.options)
    ? question.options.map(opt => String(opt || '').trim()).filter(Boolean)
    : [];

  const payload = {
    course_code: courseCode,
    class_section: classSection,
    subject_name: (subject_name || '').trim(),
    teacher_name: (teacher_name || 'Faculty Instructor').trim(),
    topic: topic,
    title: (question.title || `Task on ${topic}`).trim(),
    type: question.type || 'coding',
    statement: statement,
    marks: (question.marks !== undefined && question.marks !== null && question.marks !== '' && !isNaN(parseInt(question.marks, 10)))
      ? Math.max(0, parseInt(question.marks, 10))
      : 10,
    starter_code: question.starter_code || '',
    options: cleanOptions,
    correct_index: parseInt(question.correct_index, 10) || 0,
    hints: (question.hints || '').trim(),
    source: source || 'auto',
    source_id: (source_id || '').toString(),
    content_hash: contentHash
  };

  // Find existing question by content_hash or (course_code + class_section + statement)
  let existing = await QuestionBank.findOne({
    $or: [
      { content_hash: contentHash },
      {
        course_code: courseCode,
        class_section: classSection,
        statement: statement
      }
    ]
  });

  if (existing) {
    await QuestionBank.updateOne({ _id: existing._id }, { $set: payload });
  } else {
    payload.id = `QB-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
    await QuestionBank.create(payload);
  }
}

// ── POST /api/question-bank/auto-sync ─────────────────────────────────────────
router.post('/auto-sync', async (req, res) => {
  try {
    const { questions, question, course_code, class_section, subject_name, teacher_name, source, source_id } = req.body || {};
    const items = Array.isArray(questions) ? questions : (question ? [question] : []);
    if (items.length === 0) {
      await harvestExistingAssets();
      return res.json({ success: true, message: 'All lab and quiz assets synchronized into Question Bank.' });
    }

    for (const q of items) {
      await syncQuestionToBankDirect({
        question: q,
        course_code,
        class_section,
        subject_name,
        teacher_name,
        source,
        source_id
      });
    }
    return res.json({ success: true, message: `Synced ${items.length} question(s) to Question Bank.` });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── Harvest Existing Assets on First Boot ────────────────────────────────────
async function harvestExistingAssets() {
  try {
    // Seed canonical topics if empty
    const topicCount = await Topic.countDocuments({});
    if (topicCount === 0) {
      for (const t of CANONICAL_TOPICS) {
        await Topic.updateOne(
          { course_code: t.course_code, name: t.name },
          {
            $set: {
              id: `TOPIC-${t.course_code}-${t.slug}`.toUpperCase(),
              course_code: t.course_code,
              name: t.name,
              slug: t.slug,
              order_index: t.order
            }
          },
          { upsert: true }
        );
      }
    }

    // Harvest from Labs
    const labs = await Lab.find({}).lean();
    for (const lab of labs) {
      if (lab.questions && lab.questions.length > 0) {
        for (const q of lab.questions) {
          await syncQuestionToBankDirect({
            question: q,
            course_code: lab.course_code || 'CS-301',
            class_section: lab.class_section || 'BSCS-4A',
            subject_name: lab.subject_name || 'Data Structures',
            teacher_name: lab.teacher_name || 'Course Faculty',
            source: 'lab_auto',
            source_id: lab.id || lab.lab_id
          });
        }
      }
    }

    // Harvest from Quizzes
    const quizzes = await Quiz.find({}).lean();
    for (const quiz of quizzes) {
      if (quiz.questions && quiz.questions.length > 0) {
        for (const q of quiz.questions) {
          await syncQuestionToBankDirect({
            question: q,
            course_code: quiz.course_code || 'CS-201',
            class_section: quiz.class_section || 'BSCS-4A',
            subject_name: quiz.title || 'Midterm Examination',
            teacher_name: quiz.teacher_name || 'Course Faculty',
            source: 'quiz_auto',
            source_id: quiz.id || quiz.quiz_id
          });
        }
      }
    }
  } catch (e) {
    console.warn('Harvest warning:', e.message);
  }
}

module.exports = router;
module.exports.syncQuestionToBankDirect = syncQuestionToBankDirect;
module.exports.harvestExistingAssets = harvestExistingAssets;
module.exports.CANONICAL_TOPICS = CANONICAL_TOPICS;
