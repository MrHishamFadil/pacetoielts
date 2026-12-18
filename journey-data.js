/* Pace to IELTS — Phase 1 Journey Content & Official IELTS Reference Data
 * All practice items are 100% original.
 * Official IELTS facts cross-checked against IELTS.org / British Council / IDP / Cambridge.
 */
(function (global) {
  'use strict';

  const DATA = {
    meta: {
      version: '1.1.0',
      brand: 'Pace to IELTS',
      officialLinks: {
        testTypes: 'https://ielts.org/take-a-test/test-types',
        generalTraining: 'https://ielts.org/take-a-test/test-types/ielts-general-training-test',
        testFormat: 'https://ielts.org/take-a-test/preparation-resources/sample-test-questions',
        scoring: 'https://ielts.org/organisations/ielts-for-organisations/ielts-scoring-in-detail',
        ukvi: 'https://ielts.org/take-a-test/test-types/ielts-for-ukvi'
      }
    },

    // P02: Discover IELTS overview
    discover: {
      fullName: 'International English Language Testing System',
      owners: 'Jointly owned by the British Council, IDP: IELTS Australia, and Cambridge University Press & Assessment.',
      acceptance: 'Accepted by more than 12,500 organisations worldwide — including universities, employers, professional bodies, and immigration authorities.',
      bandScale: [
        { band: '9', label: 'Expert', desc: 'Full operational command of English.' },
        { band: '8', label: 'Very good', desc: 'Handles complex detailed argumentation well.' },
        { band: '7', label: 'Good', desc: 'Effective command with occasional inaccuracies.' },
        { band: '6', label: 'Competent', desc: 'Generally effective command despite some mistakes.' },
        { band: '5', label: 'Modest', desc: 'Partial command; copes with overall meaning.' },
        { band: '1–4', label: 'Foundation', desc: 'Building everyday and academic English skills.' }
      ],
      explainerScenes: [
        {
          id: 'scene-1',
          duration: 12,
          title: 'What is IELTS?',
          visual: 'globe',
          caption: 'IELTS measures how well you use English across four real-world skills: Listening, Reading, Writing, and Speaking.',
          transcript: 'Welcome to Pace to IELTS. IELTS stands for the International English Language Testing System. It checks your practical English across four skills — Listening, Reading, Writing, and Speaking — on a 0 to 9 band scale.',
          checkpoint: null
        },
        {
          id: 'scene-2',
          duration: 14,
          title: 'Two versions: Academic & General Training',
          visual: 'paths',
          caption: 'Everyone takes the same Listening and Speaking tests, while Reading and Writing match either Academic or General Training.',
          transcript: 'There are two main versions. IELTS Academic is for university study and professional registration. IELTS General Training is for migration, secondary education, or work experience. Listening and Speaking are identical in both.',
          checkpoint: {
            question: 'Quick check: Which two skills are identical in Academic and General Training?',
            options: ['Listening & Speaking', 'Reading & Writing', 'Reading & Listening'],
            correct: 0,
            feedbackRight: 'Spot on! Listening and Speaking are the same in both versions.',
            feedbackWrong: 'Close — Listening and Speaking are identical in both versions, while Reading and Writing differ.'
          }
        },
        {
          id: 'scene-3',
          duration: 14,
          title: 'How scoring works (0–9 bands)',
          visual: 'bands',
          caption: 'There is no pass or fail. You receive a band score from 0 to 9 (in whole or half bands) for each skill and an overall average.',
          transcript: 'IELTS has no pass or fail mark. Each skill is scored from 0 to 9 in half-band steps like 6.5 or 7.0, and your overall band is the average rounded to the nearest half band. Your target depends on your university or visa.',
          checkpoint: null
        },
        {
          id: 'scene-4',
          duration: 14,
          title: 'How Pace to IELTS helps you improve',
          visual: 'roadmap',
          caption: 'Short guided lessons, honest feedback, mistake tracking, and spaced revision — without guessing your band from one question.',
          transcript: 'On Pace to IELTS, you start with one guided question to see how exam traps work, build a personal study plan, track your mistakes, and practise with full tests suited to your track.',
          checkpoint: {
            question: 'Quick check: Can a single practice question tell you your real IELTS band?',
            options: ['Yes, immediately', 'No — you need full multi-skill practice'],
            correct: 1,
            feedbackRight: 'Exactly right. One question teaches a key skill, never a real band score.',
            feedbackWrong: 'Actually, no single question can estimate an IELTS band — full timed practice and examiner criteria are required.'
          }
        }
      ]
    },

    // P03: Examination selector (7 options)
    examReasons: [
      {
        id: 'uni',
        label: 'Undergraduate or postgraduate university study',
        sub: 'Applying to an English-taught degree programme',
        track: 'academic',
        summary: 'Universities almost always require IELTS Academic to verify you can read research texts and write structured academic arguments.'
      },
      {
        id: 'prof',
        label: 'Professional registration',
        sub: 'Medicine, nursing, pharmacy, engineering, law or teaching',
        track: 'academic',
        summary: 'Most healthcare and professional licensing bodies specify IELTS Academic, often with minimum scores in every single skill.'
      },
      {
        id: 'research',
        label: 'Academic research or scholarship',
        sub: 'Fellowships, PhD programmes or exchange grants',
        track: 'academic',
        summary: 'Scholarship boards and research institutes typically ask for IELTS Academic.'
      },
      {
        id: 'migration',
        label: 'Migration or permanent residency',
        sub: 'Australia, Canada, New Zealand or UK routes',
        track: 'general',
        summary: 'Skilled migration routes commonly ask for IELTS General Training, though specific visa categories vary by country.'
      },
      {
        id: 'secondary',
        label: 'Secondary education or vocational training',
        sub: 'High school, college diplomas or trade programmes',
        track: 'general',
        summary: 'Below-degree programmes and vocational courses often accept IELTS General Training.'
      },
      {
        id: 'work',
        label: 'Work experience or general employment abroad',
        sub: 'Workplace communication outside regulated professions',
        track: 'general',
        summary: 'Employers outside regulated academic professions often accept General Training.'
      },
      {
        id: 'unsure',
        label: 'Not sure yet — I am exploring my options',
        sub: 'Start with a clear foundation and decide later',
        track: 'academic',
        summary: 'Starting with Academic foundations is a smart move: Listening and Speaking are identical in both versions, and Pace to IELTS specialises in Academic IELTS.'
      }
    ],

    // P04: Understand the 4 exam sections (official verified facts + track-specific plans)
    skills: [
      {
        id: 'listening',
        index: 0,
        name: 'Listening',
        color: 'c0',
        sharedAcrossTracks: true,
        timing: '~30 minutes',
        timingDetail: '~30 min audio (+10 min transfer on paper; ~2 min review on computer)',
        structure: '4 parts · 40 questions (identical in Academic and General Training)',
        questionTypes: ['Form / note / table completion', 'Multiple choice', 'Matching', 'Plan / map / diagram labelling'],
        criteria: '1 mark per correct answer (out of 40). Spelling and word limits matter strictly.',
        challenge: 'Speakers often correct themselves or mention a tempting wrong detail first (distractors).',
        challengeLabel: 'I miss details when people speak.',
        sampleQ: '“Let’s meet at 6. Actually, my class ends at 6 — can we do 6:30?” → Answer: 6:30.',
        strategy: 'Read the question stem before the audio starts, predict the word type, and wait for the final confirmed detail.',
        practiceHref: 'listening.html',
        lessonHref: 'listening-distractors.html',
        planSteps: [
          'Spot self-corrections & distractors',
          'Predict missing nouns and numbers before listening',
          'Practise Part 1 & Part 2 everyday dialogues',
          'Build stamina for Part 3 & Part 4 discussions and talks'
        ],
        planStepsGeneral: [
          'Spot self-corrections & distractors (same test in GT & Academic)',
          'Predict missing nouns and numbers before listening',
          'Practise Part 1 & Part 2 everyday social dialogues',
          'Build stamina for Part 3 & Part 4 multi-speaker audio'
        ]
      },
      {
        id: 'reading',
        index: 1,
        name: 'Reading',
        color: 'c1',
        sharedAcrossTracks: false,
        timing: '60 minutes',
        timingDetail: '60 minutes total (no extra transfer time)',
        structure: '3 passages/sections · 40 questions (Academic: 3 long academic texts; General Training: everyday + workplace + 1 long text)',
        questionTypes: ['True / False / Not Given', 'Matching headings & information', 'Summary / sentence completion', 'Multiple choice'],
        criteria: '1 mark per correct answer (out of 40). Answers come strictly from the text — never outside knowledge.',
        challenge: 'Confusing “False” (text contradicts the statement) with “Not Given” (text does not say).',
        challengeLabel: 'I get stuck between two answers.',
        sampleQ: 'Text: “Closed on Sundays.” Statement: “Open on Sundays.” → False (direct contradiction).',
        strategy: 'Underline time, scope, and qualifier words (e.g. Monday–Friday vs Saturday, some vs all) before choosing.',
        practiceHref: 'reading.html',
        lessonHref: 'reading-tfng.html',
        planSteps: [
          'Master True / False / Not Given evidence checks',
          'Compare qualifiers, dates, and paraphrased claims',
          'Practise matching headings under a 20-min timer',
          'Complete a full 60-minute Academic Reading test'
        ],
        planStepsGeneral: [
          'Master True / False / Not Given checks on everyday notices',
          'Scan workplace policies and advertisements accurately',
          'Practise paraphrasing and heading matching for Section 3',
          'Work through official IELTS General Training Reading samples'
        ]
      },
      {
        id: 'writing',
        index: 2,
        name: 'Writing',
        color: 'c2',
        sharedAcrossTracks: false,
        timing: '60 minutes',
        timingDetail: '60 minutes (suggested: 20 min Task 1 · 40 min Task 2)',
        structure: '2 tasks · Task 1 (150+ words: Academic chart/map/process; GT letter) · Task 2 (250+ words essay, worth twice Task 1)',
        questionTypes: ['Academic Task 1: trends, comparisons, processes, maps', 'General Training Task 1: formal, semi-formal, or informal letter', 'Task 2 (both tracks): opinion, discussion, problem/solution, advantages/disadvantages'],
        criteria: '4 equal criteria (25% each): Task Achievement/Response, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy.',
        challenge: 'Writing vague general statements instead of developing one clear point with a reason and concrete example.',
        challengeLabel: 'I struggle to organise ideas.',
        sampleQ: 'Claim → Reason → Specific example beats listing five undeveloped ideas.',
        strategy: 'Spend 5 minutes planning your position and two focused body paragraphs before writing a single sentence.',
        practiceHref: 'writing.html',
        lessonHref: 'writing-sampler.html',
        planSteps: [
          'Build Claim → Reason → Example body paragraphs',
          'Write clear Academic Task 1 overviews without listing every number',
          'Check cohesion and avoid memorised templates',
          'Submit a timed Academic essay for criterion-based feedback'
        ],
        planStepsGeneral: [
          'Build Claim → Reason → Example Task 2 essay paragraphs',
          'Practise General Training Task 1 letters (formal, semi-formal, informal)',
          'Match tone and cover all three letter bullet points clearly',
          'Review official IELTS General Training Writing sample tasks'
        ]
      },
      {
        id: 'speaking',
        index: 3,
        name: 'Speaking',
        color: 'c3',
        sharedAcrossTracks: true,
        timing: '11–14 minutes',
        timingDetail: '11–14 minutes face-to-face or video call with a certified examiner',
        structure: '3 parts · identical in Academic and General Training (Part 1 familiar topics · Part 2 cue card · Part 3 discussion)',
        questionTypes: ['Personal questions (work, study, hometown)', 'Long turn cue card (1-min prep + 1–2 min talk)', 'Two-way analytical discussion'],
        criteria: '4 equal criteria (25% each): Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation.',
        challenge: 'Giving one-word answers or freezing mid-sentence while hunting for “fancy” vocabulary.',
        challengeLabel: 'I run out of things to say.',
        sampleQ: '“Do you like reading?” → Direct answer + why + a recent real example.',
        strategy: 'Extend every Part 1 answer to 2–3 natural sentences: Direct Answer → Reason → Concrete Detail.',
        practiceHref: 'speaking.html',
        lessonHref: 'speaking.html',
        planSteps: [
          'Extend Part 1 answers with Answer → Reason → Example',
          'Use the 1-minute Part 2 note card effectively',
          'Practise Part 3 opinion & comparison phrases',
          'Record and self-check fluency and clarity'
        ],
        planStepsGeneral: [
          'Extend Part 1 answers with Answer → Reason → Example (same in GT & Academic)',
          'Use the 1-minute Part 2 note card effectively',
          'Practise Part 3 opinion & comparison phrases',
          'Record and self-check fluency and clarity'
        ]
      }
    ],

    // P04b: One-question-at-a-time personalization flow
    personalizationQuestions: [
      {
        key: 'targetBand',
        title: 'What is your target overall band?',
        sub: 'This helps Pace to IELTS prioritise the right precision level.',
        type: 'choice',
        options: [
          { value: '6.0', label: 'Band 6.0', note: 'Solid foundation' },
          { value: '6.5', label: 'Band 6.5', note: 'Common university or visa entry' },
          { value: '7.0', label: 'Band 7.0', note: 'Competitive degrees & licensing' },
          { value: '7.5+', label: 'Band 7.5 – 8.5', note: 'High-band mastery' }
        ]
      },
      {
        key: 'currentLevel',
        title: 'How does your English feel right now?',
        sub: 'Be honest — this only tailors your starting pace.',
        type: 'choice',
        options: [
          { value: 'beginner', label: 'Building basics', note: 'Everyday topics are fine; exam texts feel hard' },
          { value: 'intermediate', label: 'Intermediate', note: 'I understand most texts but lose marks under time pressure' },
          { value: 'upper', label: 'Upper-intermediate', note: 'Comfortable in English; aiming for exam strategy & Band 7+' },
          { value: 'advanced', label: 'Advanced', note: 'Targeting Band 7.5–8.5 fine-tuning' }
        ]
      },
      {
        key: 'takenBefore',
        title: 'Have you taken IELTS before?',
        sub: 'We adjust how much exam orientation we show you.',
        type: 'choice',
        options: [
          { value: 'no', label: 'No, this is my first time', note: 'Walk me through the format step by step' },
          { value: 'once', label: 'Yes, once before', note: 'I know the basics and want to raise my score' },
          { value: 'multiple', label: 'Yes, more than once', note: 'Focus directly on my weak-skill bottlenecks' }
        ]
      },
      {
        key: 'examDate',
        title: 'When do you plan to take the exam?',
        sub: 'Pick a target date or timeframe — you can change it anytime.',
        type: 'date-or-choice',
        presets: [
          { value: '30d', label: 'Within 1 month', days: 30 },
          { value: '60d', label: 'In 2 months', days: 60 },
          { value: '90d', label: 'In 3 months', days: 90 },
          { value: 'undecided', label: 'Not booked yet', days: null }
        ]
      },
      {
        key: 'dailyMinutes',
        title: 'How much time can you realistically study per day?',
        sub: 'Consistency beats marathon sessions.',
        type: 'choice',
        options: [
          { value: 15, label: '15 minutes / day', note: 'Busy schedule · 1 micro-mission' },
          { value: 30, label: '30 minutes / day', note: 'Steady progress · 2 micro-missions' },
          { value: 60, label: '60 minutes / day', note: 'Focused prep · full section drills' },
          { value: 90, label: '90+ minutes / day', note: 'Intensive exam sprint' }
        ]
      },
      {
        key: 'hardestSkill',
        title: 'Which skill feels hardest right now?',
        sub: 'We will spotlight this skill first in your guided practice and roadmap.',
        type: 'choice',
        options: [
          { value: 'reading', label: 'Reading', note: 'Timing & True/False/Not Given traps' },
          { value: 'listening', label: 'Listening', note: 'Distractors & keeping up with audio' },
          { value: 'writing', label: 'Writing', note: 'Structure, coherence & tone' },
          { value: 'speaking', label: 'Speaking', note: 'Extending answers naturally without freezing' }
        ]
      },
      {
        key: 'motivation',
        title: 'What is your biggest motivation?',
        sub: 'We keep this visible on your dashboard when study gets tough.',
        type: 'choice',
        options: [
          { value: 'university', label: 'University admission', note: 'Securing my degree offer' },
          { value: 'career', label: 'Career & licensing', note: 'Unlocking my next professional step' },
          { value: 'migration', label: 'Relocation / visa', note: 'Meeting official language requirements' },
          { value: 'confidence', label: 'Personal mastery', note: 'Proving my English level' }
        ]
      },
      {
        key: 'learningStyle',
        title: 'How do you learn best?',
        sub: 'Shapes how your coach tips are presented.',
        type: 'choice',
        options: [
          { value: 'examples', label: 'Worked examples first', note: 'Show me a model before I try' },
          { value: 'practice', label: 'Learn by doing', note: 'Give me questions and immediate hints' },
          { value: 'mistakes', label: 'Fix my mistakes', note: 'Track traps and drill weak patterns' }
        ]
      }
    ],

    // P06–P08: Worked examples & Interactive exercises for all 4 skills (with track-aware next actions)
    exercises: {
      reading: {
        questionId: 'reading-tfng-library-01',
        skillId: 'reading',
        skillName: 'Reading',
        badge: 'True / False / Not Given',
        coachTitle: 'Find the proof before you decide.',
        coachWhy: 'True means the passage agrees. False means the passage directly contradicts the statement. Not Given means the passage simply does not tell you.',
        workedPassage: '“The campus café opens at 9 am on weekdays.”',
        workedQuestion: 'Statement: “The café opens at 9 am on Sundays.”',
        workedAnswer: 'Not Given',
        workedExplain: 'The passage only mentions weekdays. It says nothing about Sundays — so we cannot say True or False.',
        passageParts: [
          { text: 'From Monday to Friday', hl: 'yellow' },
          { text: ', the library closes at 8 pm. ', hl: null },
          { text: 'On Saturdays', hl: 'purple' },
          { text: ', it closes at 5 pm.', hl: null }
        ],
        statement: 'The library closes at 8 pm on Saturdays.',
        choices: ['True', 'False', 'Not Given'],
        correctIndex: 1,
        hints: [
          'Not quite — check which days 8 pm applies to. Look at the highlighted words in the passage above.',
          '',
          'Look closely at the second sentence — it actually does tell us the exact Saturday closing time.'
        ],
        mistakeTag: 'Qualifier / day mismatch (weekdays vs Saturdays)',
        successTitle: 'Exactly right — False!',
        successProof: 'The passage states that 8 pm is for Monday to Friday, while on Saturdays the library closes at 5 pm. That directly contradicts the statement.',
        nextActionLabel: 'Try full Academic Reading TFNG practice',
        nextHref: 'reading-tfng.html',
        nextActionLabelGeneral: 'Open official IELTS General Training Reading samples ↗',
        nextHrefGeneral: 'https://ielts.org/take-a-test/preparation-resources/sample-test-questions',
        nextExternalGeneral: true
      },

      listening: {
        questionId: 'listening-distractor-meeting-01',
        skillId: 'listening',
        skillName: 'Listening',
        badge: 'Distractor & Self-Correction',
        coachTitle: 'Listen past the first answer.',
        coachWhy: 'IELTS speakers frequently suggest one time, price, or place and then correct themselves. Always wait for the final agreed detail.',
        workedPassage: '“I booked the Tuesday slot — oh wait, my train arrives late, so I moved it to Wednesday.”',
        workedQuestion: 'Which day is the booking now?',
        workedAnswer: 'Wednesday',
        workedExplain: 'Tuesday was the distractor. “Moved it to Wednesday” is the final confirmed fact.',
        audioSrc: 'audio/journey-listening-sample.mp3',
        transcriptLines: [
          { speaker: 'Speaker A (Hannah)', text: 'Let’s meet at six to review the seminar notes.' },
          { speaker: 'Speaker B (Liam)', text: 'Actually, my lecture finishes at six. Can we make it half past six instead?' },
          { speaker: 'Speaker A (Hannah)', text: 'Yes, that works. Half past six by the main library.' }
        ],
        fallbackSpeech: 'Let us meet at six to review the seminar notes. Actually, my lecture finishes at six. Can we make it half past six instead? Yes, that works. Half past six by the main library.',
        statement: 'What time did the two students agree to meet?',
        choices: ['6:00', '6:30', '7:00'],
        correctIndex: 1,
        hints: [
          'Careful — 6:00 is the classic IELTS distractor! Listen again for why Speaker B cannot meet at six.',
          '',
          'Listen closely to the phrase “half past six” — half past means 30 minutes after the hour.'
        ],
        mistakeTag: 'Fell for first-mentioned distractor before speaker correction',
        successTitle: 'Spot on — 6:30!',
        successProof: '6:00 was mentioned first, then rejected because of a lecture. “Half past six” (6:30) is confirmed when Speaker A says “Yes, that works.”',
        nextActionLabel: 'Practise Listening Distractors',
        nextHref: 'listening-distractors.html',
        nextActionLabelGeneral: 'Practise Listening Distractors (same in GT & Academic)',
        nextHrefGeneral: 'listening-distractors.html',
        nextExternalGeneral: false
      },

      writing: {
        questionId: 'writing-task2-support-01',
        skillId: 'writing',
        skillName: 'Writing',
        badge: 'Task 2 · Paragraph Support',
        coachTitle: 'Support one clear point with a concrete reason.',
        coachWhy: 'Examiners reward developed ideas over vague lists. Follow a clean chain: Topic sentence → Specific reason → Concrete example.',
        workedPassage: 'Prompt: Should cities invest more in public parks?',
        workedQuestion: 'Stronger support:',
        workedAnswer: 'Concrete link',
        workedExplain: 'Instead of saying “Parks are good for everyone”, explain how shaded parks lower summer street temperatures and give flat-dwellers free exercise space.',
        promptContext: 'Essay topic: Some people believe universities should make a short work placement compulsory for every degree.',
        topicSentence: 'Topic sentence: “A short work placement helps graduates enter the job market more smoothly.”',
        statement: 'Which sentence best develops this topic sentence with a specific reason and example?',
        choices: [
          'Work placements are very useful and many students enjoy doing them nowadays.',
          'By spending six weeks in a real office or lab, students learn workplace software and teamwork habits that lectures alone rarely teach.',
          'Universities also have large libraries and international clubs for students.'
        ],
        correctIndex: 1,
        hints: [
          'That sentence repeats the idea in vague words (“very useful”). Look for the option that explains HOW a placement helps.',
          '',
          'That goes off-topic into libraries and clubs instead of supporting the topic sentence about work placements.'
        ],
        mistakeTag: 'Vague or off-topic supporting sentence in Task 2 paragraph',
        successTitle: 'Strong paragraph development!',
        successProof: 'Option 2 explains the mechanism (“six weeks in a real office or lab”) and gives concrete skills (“workplace software and teamwork habits”) tied directly to the topic sentence.',
        nextActionLabel: 'Try the 5-minute Writing exercise',
        nextHref: 'writing-sampler.html',
        nextActionLabelGeneral: 'Open official IELTS General Training Writing samples ↗',
        nextHrefGeneral: 'https://ielts.org/take-a-test/preparation-resources/sample-test-questions',
        nextExternalGeneral: true
      },

      speaking: {
        questionId: 'speaking-part1-extend-01',
        skillId: 'speaking',
        skillName: 'Speaking',
        badge: 'Part 1 · Extending Naturally',
        coachTitle: 'Use the 3-beat frame: Answer → Reason → Example.',
        coachWhy: 'Short yes/no replies limit your Fluency and Lexical scores. Adding one reason and one concrete detail sounds natural and confident.',
        workedPassage: 'Examiner: “Do you prefer studying in the morning or at night?”',
        workedQuestion: 'Band 7+ pattern:',
        workedAnswer: 'Direct + Why + Detail',
        workedExplain: '“Definitely in the morning, because my mind is fresh and the house is quiet — for instance, I usually review Reading passages before breakfast.”',
        promptContext: 'Examiner (Part 1): “Do you enjoy visiting libraries or quiet study spaces?”',
        statement: 'Choose the most effective IELTS Part 1 response structure (then run your 3-point self-check):',
        choices: [
          'Yes, I like libraries. They are quiet.',
          'Yes, I really do, mainly because being around other focused people stops me checking my phone — last week I finished two full Reading sections at my local library.',
          'Libraries represent a quintessential repository of erudition in contemporary society.'
        ],
        correctIndex: 1,
        hints: [
          'Clear and polite, but too brief for a higher Fluency score — look for the response that adds a natural reason and a real example.',
          '',
          'Watch out for memorised, overly formal wording! Speaking Part 1 rewards natural, conversational English rather than textbook vocabulary.'
        ],
        selfCheck: [
          'I gave a direct answer in the first 5 seconds',
          'I added a clear reason (because / mainly since)',
          'I included one concrete personal example'
        ],
        mistakeTag: 'Too brief or overly memorised Speaking Part 1 response',
        successTitle: 'Natural, extended response!',
        successProof: 'Option 2 hits all three beats: direct answer (“Yes, I really do”), natural reason (“stops me checking my phone”), and specific detail (“finished two full Reading sections last week”).',
        nextActionLabel: 'Explore Speaking practice',
        nextHref: 'speaking.html',
        nextActionLabelGeneral: 'Explore Speaking practice (same in GT & Academic)',
        nextHrefGeneral: 'speaking.html',
        nextExternalGeneral: false
      }
    },

    // P12: Visual Interactive Roadmap Nodes — Academic track
    roadmapNodes: [
      {
        id: 'discover',
        step: 1,
        title: 'Meet IELTS & Choose Track',
        skill: 'Foundation',
        est: '3 min',
        desc: 'Understand the 4 skills, 0–9 band scale, and Academic vs General Training.',
        actionLabel: 'Review Discover IELTS',
        actionType: 'goto',
        targetStep: 1
      },
      {
        id: 'personalize',
        step: 2,
        title: 'Personalise Your Study Plan',
        skill: 'Planning',
        est: '2 min',
        desc: 'Set your target band, exam timeline, daily study minutes, and priority skill.',
        actionLabel: 'Update my preferences',
        actionType: 'goto',
        targetStep: 4
      },
      {
        id: 'first-guided',
        step: 3,
        title: 'Guided Skill Warm-Up',
        skill: 'Core Strategy',
        est: '5 min',
        desc: 'Complete a worked example and interactive question with instant trap-spotting hints.',
        actionLabel: 'Practise another skill',
        actionType: 'goto',
        targetStep: 5
      },
      {
        id: 'diagnostic',
        step: 4,
        title: '30-Minute Academic Diagnostic Test',
        skill: 'Academic Reading & Listening',
        est: '30 min',
        desc: 'Pinpoint your real strengths and weak question types across Academic Reading and Listening.',
        actionLabel: 'Open Free Diagnostic →',
        actionType: 'link',
        href: 'diagnostic.html'
      },
      {
        id: 'timed-drills',
        step: 5,
        title: 'Full Timed Academic Practice',
        skill: 'All 4 Academic Skills',
        est: '45–60 min',
        desc: 'Work through full original Academic Reading, Listening, Writing, and Speaking sets.',
        actionLabel: 'Browse Academic Practice →',
        actionType: 'link',
        href: 'reading.html'
      },
      {
        id: 'tutor-feedback',
        step: 6,
        title: 'Criterion-Based Tutor Feedback',
        skill: 'Writing & Speaking',
        est: 'Weekly',
        desc: 'See how Mr Hisham marks Academic Writing and Speaking against official IELTS band descriptors.',
        actionLabel: 'How Marking Works →',
        actionType: 'link',
        href: 'how-marking-works.html'
      }
    ],

    // P12: Visual Interactive Roadmap Nodes — General Training track (strictly GT-appropriate, no Academic-only recs)
    roadmapNodesGeneral: [
      {
        id: 'discover',
        step: 1,
        title: 'Meet IELTS & Confirm GT Track',
        skill: 'Foundation',
        est: '3 min',
        desc: 'Understand the 4 skills, 0–9 band scale, and confirm whether you need General Training or IELTS for UKVI.',
        actionLabel: 'Review Discover IELTS',
        actionType: 'goto',
        targetStep: 1
      },
      {
        id: 'personalize',
        step: 2,
        title: 'Personalise Your GT Study Plan',
        skill: 'Planning',
        est: '2 min',
        desc: 'Set your target band, exam timeline, daily study minutes, and priority skill.',
        actionLabel: 'Update my preferences',
        actionType: 'goto',
        targetStep: 4
      },
      {
        id: 'first-guided',
        step: 3,
        title: 'Guided Skill Warm-Up',
        skill: 'Core Strategy',
        est: '5 min',
        desc: 'Practise trap-spotting in Listening, Speaking, Reading TFNG, and Task 2 paragraph structure.',
        actionLabel: 'Practise another skill',
        actionType: 'goto',
        targetStep: 5
      },
      {
        id: 'gt-shared-skills',
        step: 4,
        title: 'Listening & Speaking Practice (Shared Format)',
        skill: 'Listening & Speaking',
        est: '25–30 min',
        desc: 'Listening and Speaking are identical in IELTS General Training and Academic — practise freely on Pace to IELTS.',
        actionLabel: 'Open Listening Practice →',
        actionType: 'link',
        href: 'listening.html'
      },
      {
        id: 'gt-official-rw',
        step: 5,
        title: 'Official General Training Reading & Writing',
        skill: 'GT Reading & GT Letters',
        est: '60 min',
        desc: 'Pace to IELTS specialises in Academic Reading & Writing. For authentic General Training workplace passages and Task 1 letters, use official IELTS.org sample materials.',
        actionLabel: 'Official IELTS GT Samples ↗',
        actionType: 'external',
        href: 'https://ielts.org/take-a-test/preparation-resources/sample-test-questions'
      },
      {
        id: 'gt-scoring',
        step: 6,
        title: 'Official General Training Scoring Guide',
        skill: 'Band Criteria & UKVI Check',
        est: '10 min',
        desc: 'Review official IELTS General Training Reading band conversion and verify whether your visa requires IELTS for UKVI.',
        actionLabel: 'Official GT Test Guide ↗',
        actionType: 'external',
        href: 'https://ielts.org/take-a-test/test-types/ielts-general-training-test'
      }
    ],

    // P12: "Ask Mr Hisham" Rules-Based Contextual Study Coach KB
    coachQA: [
      {
        id: 'tfng',
        prompt: 'False vs Not Given — how do I stop mixing them up?',
        keywords: ['false', 'not given', 'tfng', 'reading', 'true'],
        answer: 'Use the contradiction test: if you can point to a sentence in the passage that proves the statement is WRONG (like “closes at 5 pm” vs “closes at 8 pm”), choose False. If the passage simply does not give enough information to prove it right OR wrong, choose Not Given. Never use outside knowledge.'
      },
      {
        id: 'distractors',
        prompt: 'How do I stop falling for Listening distractors?',
        keywords: ['listening', 'distractor', 'audio', 'correction', 'miss'],
        answer: 'IELTS speakers love mentioning a tempting first answer and then changing it with words like “actually”, “oh wait”, “instead”, or “sorry, I meant”. Keep your pencil hovering until the speaker finishes the turn and confirms the final detail.'
      },
      {
        id: 'writing',
        prompt: 'How should I structure a Task 2 body paragraph?',
        keywords: ['writing', 'task 2', 'essay', 'paragraph', 'structure', 'ideas'],
        answer: 'Keep each body paragraph focused on ONE central idea using 4 clean sentences: (1) Clear topic sentence, (2) Explanation of why or how, (3) Specific, realistic example, and (4) Short link back to the essay question. Depth beats listing five shallow points.'
      },
      {
        id: 'speaking',
        prompt: 'What if I freeze or run out of things to say in Speaking?',
        keywords: ['speaking', 'freeze', 'short', 'fluency', 'part 1', 'part 2'],
        answer: 'Fall back on the 3-beat frame: Direct Answer → Reason → Real Example. If you need half a second to think in Part 3, use natural thinking phrases like “That’s an interesting question — from what I’ve noticed…” instead of going silent.'
      },
      {
        id: 'routine',
        prompt: 'Build me a realistic 15–30 minute daily IELTS routine.',
        keywords: ['routine', 'daily', 'time', 'busy', 'plan', 'schedule', 'minutes'],
        answer: 'With 15–30 minutes a day: Mon/Wed = 1 Reading passage type + log mistakes; Tue/Thu = 1 Listening part at 1x speed (check distractors); Fri = 1 Writing body paragraph; Sat = 5-min Speaking self-recording + review your Mistake Notebook.'
      },
      {
        id: 'band',
        prompt: 'Can this guided start tell me my real IELTS band?',
        keywords: ['band', 'score', 'estimate', 'predict', 'diagnostic'],
        answer: 'No — Pace to IELTS never guesses your band from a single question. Complete the guided warm-up first, then move on to full timed practice matched to your Academic or General Training track.'
      }
    ],

    // P13: Private 3-tier preview comparison (ONLY rendered when ?preview=tiers is in URL; zero currency/SAR text)
    tiersPreview: [
      {
        name: 'Free (Available Now)',
        badge: 'Active · Free',
        highlight: false,
        note: 'Everything on Pace to IELTS today is free to use.',
        features: [
          'Full guided IELTS start & interactive explainer',
          'Original Academic Reading & Listening practice tests',
          '30-minute Academic Diagnostic & 5-minute Writing exercise',
          'Personal Mistake Notebook & Spaced Revision schedule',
          'Visual Learning Roadmap & automated study tips'
        ]
      },
      {
        name: 'Premium (Private Concept Preview)',
        badge: 'Concept Preview',
        highlight: true,
        note: 'Internal preview only — not on sale and no checkout exists.',
        features: [
          'Everything in Free',
          'Extended adaptive micro-drill packs across all question types',
          'Deep multi-test accuracy analytics & timing heatmaps',
          'Downloadable revision packs & custom study calendars'
        ]
      },
      {
        name: 'Premium + Tutor Coach (Private Concept Preview)',
        badge: 'Concept Preview',
        highlight: false,
        note: 'Internal preview only — current class students already use Tutor Feedback.',
        features: [
          'Everything in Premium Concept Preview',
          'Regular Writing & Speaking marking by Mr Hisham',
          'Personalised weekly homework assignments & band-criteria notes',
          'Exam-week readiness review'
        ]
      }
    ]
  };

  global.PTI_JOURNEY_DATA = DATA;
})(window);
