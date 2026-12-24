import {
  AppLanguage,
  JournalChecklistRecord,
  ManuscriptInput,
  RecommendationResult,
  SubmissionRecord,
} from '../types';
import { getCasOptionLabel, getIndexOptionLabel, getRejectionTagLabel } from '../i18n/translations';
import { computeEffectiveExcludedJournals } from './submissionUtils';

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Build a clean, human-readable Markdown prompt for external AI web chats
 * (DeepSeek / Kimi / ChatGPT / Gemini Web) — never asks for raw JSON.
 */
export function buildJournalRecommendPrompt(
  input: ManuscriptInput,
  submissions: SubmissionRecord[],
  lang: AppLanguage,
  showCasMetrics: boolean
): string {
  const isEn = lang === 'en';
  const count = input.recommendCount ?? 9;
  const tierQuota = Math.max(2, Math.floor(count / 3));
  const excludedEntries = computeEffectiveExcludedJournals(input, submissions);
  const excludedNames = excludedEntries.map((e) => e.name);
  const rejectionTags = Array.from(
    new Set(submissions.flatMap((s) => s.rejectionTags))
  );

  const primaryList = input.primaryDisciplines ?? [];
  const interList = input.interdisciplinaryFocus ?? [];
  const targetIndexes = (input.targetIndexes ?? []).map((idx) =>
    getIndexOptionLabel(idx, lang)
  );
  const casList = (input.casPartitions ?? []).map((p) => getCasOptionLabel(p, lang));
  const jcrList = input.jcrPartitions ?? [];

  if (isEn) {
    const lines: string[] = [
      `You are a senior international academic publishing advisor. Please recommend ${count} well-matched target journals for my manuscript below.`,
      '',
      '### Manuscript Details',
      `- Title: ${input.title.trim() || '[Please paste your manuscript title here]'}`,
      `- Keywords: ${input.keywords.trim() || 'Not specified'}`,
      `- Primary Discipline(s): ${primaryList.length > 0 ? primaryList.join(', ') : 'Infer from title & abstract'}`,
      `- Interdisciplinary Focus: ${interList.length > 0 ? interList.join(', ') : 'Infer from title & abstract'}`,
      `- Abstract:\n${input.abstract.trim() || '[Please paste your manuscript abstract here]'}`,
      '',
      '### Target Journal Preferences',
      `- Indexing Databases: ${targetIndexes.length > 0 ? targetIndexes.join(', ') : 'SCIE / SSCI core journals preferred'}`,
      `- Exclude Pure ESCI Journals: ${input.excludePureEsci ? 'YES (strictly exclude ESCI-only journals)' : 'No'}`,
      `- JCR Quartile Preference: ${jcrList.length > 0 ? jcrList.join(', ') : 'Any'}`,
      ...(showCasMetrics
        ? [
            `- CAS Partition Preference: ${casList.length > 0 ? casList.join(', ') : 'Any'}`,
            `- Prefer CAS Top Journals: ${input.preferCasTop ? 'Yes' : 'No'}`,
            `- Avoid CAS Early Warning Journals: ${input.avoidWarningJournals ? 'Yes' : 'No'}`,
          ]
        : []),
      `- Open Access Preference: ${input.oaPreference || 'Any'}`,
      `- Review Speed Priority: ${input.speedPriority || 'Balanced'}`,
    ];

    if (input.references.trim()) {
      lines.push('', '### Key References (for citation-based journal clues)', input.references.trim().slice(0, 3000));
    }

    if (excludedNames.length > 0) {
      lines.push(
        '',
        '### STRICT EXCLUSION LIST (DO NOT RECOMMEND)',
        `Never recommend any of the following journals OR their common abbreviations/acronyms/short titles: ${excludedNames.join('; ')}`
      );
    }

    if (rejectionTags.length > 0) {
      lines.push(
        '',
        '### Past Rejection Risks to Mitigate',
        `Previously encountered issues: ${rejectionTags.map((t) => getRejectionTagLabel(t, 'en')).join(', ')}. Please explain how each newly recommended journal mitigates these risks.`
      );
    }

    lines.push(
      '',
      '### Output Format Requirements (Human-Readable Markdown, NO Raw JSON)',
      `Please organize the ${count} journals strictly from highest to safest tier:`,
      `1. 🏆 Reach / Top (${tierQuota} journals — high-impact flagship journals)`,
      `2. 🎯 Best Fit (${tierQuota} journals — strongest thematic alignment & balanced difficulty)`,
      `3. 🛡️ Safe Choice (${tierQuota} journals — higher acceptance rate & author-friendly review)`,
      '',
      'For each journal, clearly provide:',
      '- Full journal name, publisher, indexing database (SCIE/SSCI/etc.), JCR quartile, and approximate Impact Factor (note if approximate)',
      '- Why it fits my manuscript & how it avoids past rejection risks',
      '- Typical review speed, Open Access / free subscription option, and practical submission tips',
      '- Official homepage search tip or verified publisher URL (do NOT fabricate uncertain URLs)',
      '',
      'At the end, also briefly suggest 2–3 relevant Special Issue themes to search for.'
    );

    return lines.join('\n');
  }

  const lines: string[] = [
    `你是一位资深国际学术期刊主编兼 SCI/SSCI 科研发表顾问。请根据以下论文信息，为我精准推荐 ${count} 本最合适的目标投稿期刊。`,
    '',
    '### 一、论文基本信息',
    `- 论文标题：${input.title.trim() || '【请在此填入您的论文标题】'}`,
    `- 关键词：${input.keywords.trim() || '未填写'}`,
    `- 主学科方向：${primaryList.length > 0 ? primaryList.join('、') : '请根据标题与摘要自动判断'}`,
    `- 交叉/细分方向：${interList.length > 0 ? interList.join('、') : '请根据标题与摘要自动判断'}`,
    `- 论文摘要：\n${input.abstract.trim() || '【请在此粘贴您的论文摘要】'}`,
    '',
    '### 二、选刊偏好与分区约束',
    `- 目标索引库：${targetIndexes.length > 0 ? targetIndexes.join('、') : 'SCIE / SSCI 核心期刊优先'}`,
    `- 严格排除纯 ESCI 期刊：${input.excludePureEsci ? '是（请勿推荐仅 ESCI 收录的期刊）' : '否'}`,
    `- 中科院分区偏好：${casList.length > 0 ? casList.join('、') : '不限'}`,
    `- JCR 分区偏好：${jcrList.length > 0 ? jcrList.join('、') : '不限'}`,
    `- 优先中科院 Top 期刊：${input.preferCasTop ? '是' : '否'}`,
    `- 尽量规避中科院预警期刊：${input.avoidWarningJournals ? '是' : '否'}`,
    `- 开放获取（OA）偏好：${input.oaPreference || '不限'}`,
    `- 审稿周期偏好：${input.speedPriority || '均衡'}`,
  ];

  if (input.references.trim()) {
    lines.push('', '### 三、参考文献线索（供反推高频相关期刊）', input.references.trim().slice(0, 3000));
  }

  if (excludedNames.length > 0) {
    lines.push(
      '',
      '### 严禁重复推荐名单（最高优先级）',
      `以下期刊我已投过、被拒或手动排除，请绝对不要再次推荐（包括它们的常见英文缩写、首字母缩略词或简称）：${excludedNames.join('；')}`
    );
  }

  if (rejectionTags.length > 0) {
    lines.push(
      '',
      '### 历史拒稿避坑重点',
      `此前曾遇到的拒稿原因包括：${rejectionTags.join('、')}。请在每本推荐期刊的理由中说明如何针对性规避这些问题。`
    );
  }

  lines.push(
    '',
    '### 输出排版要求（请输出清晰易读的中文排版，不要输出 JSON 代码）',
    `请将推荐的 ${count} 本期刊严格按照从高到低的三个投稿梯队分组呈现：`,
    `1. 🏆 冲刺顶刊（${tierQuota} 本：高影响力 / 一区顶刊）`,
    `2. 🎯 精准匹配（${tierQuota} 本：主题最契合、投稿难度适中）`,
    `3. 🛡️ 稳妥保底（${tierQuota} 本：录用率相对较高、审稿友好）`,
    '',
    '每本期刊请清晰列出以下信息：',
    '- 期刊英文全称、出版社、检索类型（SCIE/SSCI等）、中科院分区与 JCR 分区、参考影响因子',
    '- 与本论文的核心匹配理由、审稿周期与免费订阅/OA 选项、实用投稿避坑建议',
    '- 官网检索建议或 100% 确定的官方主页入口（切勿编造不存在的死链接）',
    '',
    '最后请顺带总结 2~3 个值得关注的相关特刊（Special Issue）检索关键词方向。'
  );

  return lines.join('\n');
}

/**
 * Build a clean, human-readable 6-category Markdown checkbox prompt
 * for external AI web chats (DeepSeek / Kimi / ChatGPT / Gemini Web).
 */
export function buildChecklistPrompt(
  journalName: string,
  guideText: string,
  manuscriptTitle: string,
  lang: AppLanguage
): string {
  const isEn = lang === 'en';
  const cleanedJournal = journalName.trim();
  const cleanedGuide = guideText.trim();
  const hasGuide = cleanedGuide.length >= 20;

  if (isEn) {
    const lines: string[] = [
      `You are a meticulous academic journal production editor. Please generate a practical, interactive Markdown checkbox pre-submission checklist for submitting my manuscript to "${cleanedJournal || '[Target Journal Name]'}".`,
    ];
    if (manuscriptTitle.trim()) {
      lines.push(`- Manuscript Title (for context): ${manuscriptTitle.trim()}`);
    }
    if (hasGuide) {
      lines.push(
        '',
        '### Pasted Official Guide for Authors Text',
        cleanedGuide.slice(0, 12000),
        '',
        '### Anti-Hallucination & Source Rules',
        '- Extract requirements STRICTLY from the pasted Guide text above and label them [📄 From Official Guide].',
        '- Do NOT fabricate word limits, DPI requirements, fees, or template rules that are absent from the text; for missing categories or details that may change, add a practical reminder labeled [⚠️ Verify Latest Official Guide].'
      );
    } else {
      lines.push(
        '',
        '### Anti-Hallucination & Source Rules',
        '- I did not paste the Guide for Authors text. Generate a practical reference checklist based on common editorial norms for this journal and its publisher.',
        '- STRICTLY avoid fabricating uncertain exact word limits, fees, or template links; label items whose exact thresholds vary or may change with [⚠️ Verify Latest Official Guide].'
      );
    }

    lines.push(
      '',
      '### Output Format (Clean Markdown Checkbox List `- [ ] ...`, NO Raw JSON)',
      'Please organize the checklist cleanly into these 6 categories:',
      '1. Manuscript Structure & Word Limits (main text/abstract limits, title style, Highlights/Key Points, keyword count)',
      '2. Blinding & Anonymization (single vs. double-blind, separate Title Page, removing author/funding identifiers)',
      '3. Formatting & File Types (Word/LaTeX, font & line spacing, line numbers, section order)',
      '4. Figures, Tables & Supplementary Materials (TIFF/EPS/PDF, DPI, captions placement, table norms, supplementary files)',
      '5. References & Citation Style (APA / numbered / author-year, DOI & citation formatting)',
      '6. Required Additional Files & Declarations (Cover Letter, CRediT author contributions, Data Availability, Conflict of Interest, AI-use disclosure)'
    );
    return lines.join('\n');
  }

  const lines: string[] = [
    `你是一位严谨细致的国际学术期刊出版编辑。请为我准备一份面向目标期刊《${cleanedJournal || '【请填入目标期刊名称】'}》的投前格式自查核对清单。`,
  ];
  if (manuscriptTitle.trim()) {
    lines.push(`- 论文标题（供参考）：${manuscriptTitle.trim()}`);
  }

  if (hasGuide) {
    lines.push(
      '',
      '### 我粘贴的官网 Guide for Authors 原文如下：',
      cleanedGuide.slice(0, 12000),
      '',
      '### 严谨性要求（严禁编造）',
      '- 请严格依据上述官网原文逐条提取具体要求，并在每条末尾标注【📄 依据官网指南】。',
      '- 若某一大类在原文中未提及，请补充常见必查提醒，严禁编造原文中不存在的数字或要求，并标注【⚠️ 请核对官网最新细则】。'
    );
  } else {
    lines.push(
      '',
      '### 严谨性要求（严禁编造）',
      '- 我暂未粘贴官网 Guide for Authors 原文，请基于该期刊及所属出版社的常见规范生成实用参考清单。',
      '- 严禁编造不确定的精确字数上限、最新费用或具体模板要求；凡可能随时间变动的细则，请在条目末尾明确标注【⚠️ 请核对官网最新细则】。'
    );
  }

  lines.push(
    '',
    '### 输出排版要求（请直接输出带复选框 `- [ ] ` 的 Markdown 清单，不要输出 JSON 代码）',
    '请严格按以下 6 大类分组整理：',
    '1. 稿件结构与字数（正文/摘要字数上限、标题要求、Highlights / Key Points、关键词数量）',
    '2. 盲审与匿名要求（单盲/双盲、是否需拆分独立 Title Page、正文隐匿作者及基金信息）',
    '3. 排版与文件格式（Word/LaTeX 要求、字体行距、连续行号、标准章节顺序）',
    '4. 图表与补充材料（图片格式 TIFF/EPS/PDF、分辨率 DPI、图注位置、表格规范、Supplementary 文件）',
    '5. 参考文献与引用风格（APA / 编号制 / 著者-出版年制、DOI 与数量要求）',
    '6. 必备附加文件与声明（Cover Letter、CRediT 作者贡献、数据可用性声明、利益冲突声明、AI 使用声明等）'
  );

  return lines.join('\n');
}

/**
 * Zero-cost built-in demo recommendation result (9 journals across 3 tiers)
 * Never saved into user's real localStorage projects.
 */
export function getDemoRecommendation(lang: AppLanguage): RecommendationResult {
  const isEn = lang === 'en';
  const today = new Date().toISOString();

  if (isEn) {
    return {
      generatedAt: today,
      strategySummary:
        'Demo Preview (Topic: Multi-source satellite & machine learning urban heat island modeling): Your study sits at the high-demand intersection of Remote Sensing, Urban Climate, and GeoAI. This balanced 9-journal ladder starts with 3 flagship Reach journals, anchors on 3 high-fit Target journals with strong methodological alignment, and secures 3 author-friendly Safe options for rapid turnaround.',
      inferredDisciplines: {
        primaryDisciplines: ['Environmental Science', 'Remote Sensing'],
        interdisciplinaryFocus: ['Urban Climate', 'Machine Learning', 'Geospatial Analytics'],
      },
      journals: [
        {
          name: 'Remote Sensing of Environment',
          publisher: 'Elsevier',
          issn: '0034-4257',
          indexType: 'SCIE',
          journalPositioning: 'Core Flagship',
          submissionTier: 'Reach / Top',
          coveredDisciplines: ['Remote Sensing', 'Urban Climate', 'Machine Learning'],
          impactFactor: '11.1',
          casQuartile: '中科院1区 Top',
          jcrQuartile: 'Q1',
          reviewSpeed: '6–10 weeks',
          openAccess: 'Hybrid (Free Subscription)',
          apcEstimate: 'Free subscription / ~$4,100 OA',
          matchScore: 93,
          matchReason:
            'Flagship journal in remote sensing with strong appetite for physics-informed ML fusion of multi-sensor thermal imagery.',
          rejectionMitigation:
            'Demonstrate cross-city transferability and ablation comparisons against standard baselines to pass strict novelty screening.',
          submissionTips:
            'Include 3–5 concise Highlights (<=85 characters each) and validate against in-situ meteorological stations.',
          officialUrl: 'https://www.sciencedirect.com/journal/remote-sensing-of-environment',
        },
        {
          name: 'ISPRS Journal of Photogrammetry and Remote Sensing',
          publisher: 'Elsevier',
          issn: '0924-2716',
          indexType: 'SCIE',
          journalPositioning: 'Core Flagship',
          submissionTier: 'Reach / Top',
          coveredDisciplines: ['Remote Sensing', 'Geospatial Analytics', 'Machine Learning'],
          impactFactor: '10.6',
          casQuartile: '中科院1区 Top',
          jcrQuartile: 'Q1',
          reviewSpeed: '5–9 weeks',
          openAccess: 'Hybrid (Free Subscription)',
          apcEstimate: 'Free subscription / ~$3,900 OA',
          matchScore: 91,
          matchReason:
            'Premier venue for geospatial deep learning architectures and high-resolution urban remote sensing benchmarks.',
          rejectionMitigation:
            'Provide reproducible code/dataset links and clear computational complexity metrics to satisfy methodological reviewers.',
          submissionTips:
            'Emphasize algorithmic generalizability beyond a single metropolitan study area in both Abstract and Cover Letter.',
          officialUrl:
            'https://www.sciencedirect.com/journal/isprs-journal-of-photogrammetry-and-remote-sensing',
        },
        {
          name: 'Sustainable Cities and Society',
          publisher: 'Elsevier',
          issn: '2210-6707',
          indexType: 'SCIE',
          journalPositioning: 'Interdisciplinary Fit',
          submissionTier: 'Reach / Top',
          coveredDisciplines: ['Urban Climate', 'Environmental Science', 'Geospatial Analytics'],
          impactFactor: '10.5',
          casQuartile: '中科院1区 Top',
          jcrQuartile: 'Q1',
          reviewSpeed: '4–8 weeks',
          openAccess: 'Hybrid (Free Subscription)',
          apcEstimate: 'Free subscription / ~$4,200 OA',
          matchScore: 90,
          matchReason:
            'Highly receptive to urban heat mitigation modeling linked directly to actionable urban planning and climate adaptation.',
          rejectionMitigation:
            'Bridge algorithmic accuracy with concrete urban planning policy implications in the Discussion section.',
          submissionTips:
            'Add a clear graphical abstract illustrating the modeling pipeline and policy takeaways.',
          officialUrl: 'https://www.sciencedirect.com/journal/sustainable-cities-and-society',
        },
        {
          name: 'Building and Environment',
          publisher: 'Elsevier',
          issn: '0360-1323',
          indexType: 'SCIE',
          journalPositioning: 'Core Flagship',
          submissionTier: 'Best Fit',
          coveredDisciplines: ['Urban Climate', 'Environmental Science'],
          impactFactor: '7.1',
          casQuartile: '中科院1区 Top',
          jcrQuartile: 'Q1',
          reviewSpeed: '4–6 weeks',
          openAccess: 'Hybrid (Free Subscription)',
          apcEstimate: 'Free subscription / ~$4,000 OA',
          matchScore: 95,
          matchReason:
            'Top thematic fit for microclimate thermal modeling and urban morphology impacts on surface temperature.',
          rejectionMitigation:
            'Include clear uncertainty quantification and seasonal sensitivity tests across winter and summer periods.',
          submissionTips:
            'Check the journal’s strict figure resolution guidelines (300–500 DPI) and concise abstract structure.',
          officialUrl: 'https://www.sciencedirect.com/journal/building-and-environment',
        },
        {
          name: 'Urban Climate',
          publisher: 'Elsevier',
          issn: '2212-0955',
          indexType: 'SCIE',
          journalPositioning: 'Interdisciplinary Fit',
          submissionTier: 'Best Fit',
          coveredDisciplines: ['Urban Climate', 'Remote Sensing', 'Environmental Science'],
          impactFactor: '6.0',
          casQuartile: '中科院2区',
          jcrQuartile: 'Q1',
          reviewSpeed: '5–8 weeks',
          openAccess: 'Hybrid (Free Subscription)',
          apcEstimate: 'Free subscription / ~$3,300 OA',
          matchScore: 94,
          matchReason:
            'Dedicated urban climatology readership that values multi-source satellite thermal analysis and interpretable ML.',
          rejectionMitigation:
            'Clarify physical interpretability of SHAP/feature importance results so climatology reviewers see domain depth.',
          submissionTips:
            'Explicitly relate your thermal metrics to Local Climate Zones (LCZ) if applicable.',
          officialUrl: 'https://www.sciencedirect.com/journal/urban-climate',
        },
        {
          name: 'International Journal of Applied Earth Observation and Geoinformation',
          publisher: 'Elsevier',
          issn: '1569-8432',
          indexType: 'SCIE',
          journalPositioning: 'Interdisciplinary Fit',
          submissionTier: 'Best Fit',
          coveredDisciplines: ['Remote Sensing', 'Geospatial Analytics', 'Machine Learning'],
          impactFactor: '7.6',
          casQuartile: '中科院1区 Top',
          jcrQuartile: 'Q1',
          reviewSpeed: '4–7 weeks',
          openAccess: 'Gold OA',
          apcEstimate: '~$2,800 OA',
          matchScore: 92,
          matchReason:
            'Directly aligns with operational earth observation workflows combining Landsat/Sentinel imagery and ML models.',
          rejectionMitigation:
            'Verify OA budget early; emphasize scalable workflow design and clear validation splits.',
          submissionTips:
            'Follow Elsevier’s Your Paper Your Way formatting for fast initial technical screening.',
          officialUrl:
            'https://www.sciencedirect.com/journal/international-journal-of-applied-earth-observation-and-geoinformation',
        },
        {
          name: 'Ecological Indicators',
          publisher: 'Elsevier',
          issn: '1470-160X',
          indexType: 'SCIE',
          journalPositioning: 'Interdisciplinary Fit',
          submissionTier: 'Safe Choice',
          coveredDisciplines: ['Environmental Science', 'Geospatial Analytics'],
          impactFactor: '7.0',
          casQuartile: '中科院2区',
          jcrQuartile: 'Q1',
          reviewSpeed: '4–6 weeks',
          openAccess: 'Gold OA',
          apcEstimate: '~$2,900 OA',
          matchScore: 86,
          matchReason:
            'Strong track record publishing spatial-temporal ecological and thermal stress indicator studies with smooth turnaround.',
          rejectionMitigation:
            'Frame your thermal index explicitly as a reproducible urban ecological indicator.',
          submissionTips:
            'Keep Introduction tightly scoped around indicator design and ecological monitoring relevance.',
          officialUrl: 'https://www.sciencedirect.com/journal/ecological-indicators',
        },
        {
          name: 'GIScience & Remote Sensing',
          publisher: 'Taylor & Francis',
          issn: '1548-1603',
          indexType: 'SCIE',
          journalPositioning: 'Core Flagship',
          submissionTier: 'Safe Choice',
          coveredDisciplines: ['Remote Sensing', 'Geospatial Analytics'],
          impactFactor: '6.0',
          casQuartile: '中科院2区',
          jcrQuartile: 'Q1',
          reviewSpeed: '5–8 weeks',
          openAccess: 'Gold OA',
          apcEstimate: '~$2,400 OA',
          matchScore: 85,
          matchReason:
            'Constructive peer review process well suited for applied geospatial modeling and satellite downscaling research.',
          rejectionMitigation:
            'Include clear spatial autocorrelation checks in your train/test split design.',
          submissionTips:
            'Prepare clean vector maps with scale bars, north arrows, and colorblind-safe thermal palettes.',
          officialUrl: 'https://www.tandfonline.com/journals/tgrs20',
        },
        {
          name: 'Journal of Environmental Management',
          publisher: 'Elsevier',
          issn: '0301-4797',
          indexType: 'SCIE',
          journalPositioning: 'Interdisciplinary Fit',
          submissionTier: 'Safe Choice',
          coveredDisciplines: ['Environmental Science', 'Urban Climate'],
          impactFactor: '8.0',
          casQuartile: '中科院2区 Top',
          jcrQuartile: 'Q1',
          reviewSpeed: '4–7 weeks',
          openAccess: 'Hybrid (Free Subscription)',
          apcEstimate: 'Free subscription / ~$3,800 OA',
          matchScore: 84,
          matchReason:
            'Broad interdisciplinary environmental scope with practical decision-support orientation and free subscription publishing.',
          rejectionMitigation:
            'Add a dedicated subsection translating model outputs into concrete municipal heat-management strategies.',
          submissionTips:
            'Ensure your CRediT author statement and Data Availability statement are complete at initial upload.',
          officialUrl: 'https://www.sciencedirect.com/journal/journal-of-environmental-management',
        },
      ],
      specialIssues: [
        {
          title: 'GeoAI and Multi-Sensor Thermal Remote Sensing for Resilient Urban Climates',
          journalName: 'Urban Climate',
          publisher: 'Elsevier',
          indexType: 'SCIE',
          impactFactor: '6.0',
          casQuartile: '中科院2区',
          jcrQuartile: 'Q1',
          deadline: 'Rolling / Verify Official Call',
          guestEditors: 'Editorial Board Special Collection',
          fitReason:
            'Directly spotlights multi-source satellite thermal fusion and explainable ML for urban heat adaptation.',
          rejectionMitigation:
            'Focus on physical interpretability and transferability across multiple urban zones.',
          officialUrl: 'https://www.sciencedirect.com/journal/urban-climate',
        },
        {
          title: 'High-Resolution Urban Thermal Mapping & Climate-Responsive Planning',
          journalName: 'Sustainable Cities and Society',
          publisher: 'Elsevier',
          indexType: 'SCIE',
          impactFactor: '10.5',
          casQuartile: '中科院1区 Top',
          jcrQuartile: 'Q1',
          deadline: 'Verify Latest Deadline on Site',
          guestEditors: 'Special Issue Editorial Team',
          fitReason:
            'Ideal if you highlight quantitative cooling strategies alongside your modeling results.',
          rejectionMitigation:
            'Pair technical model gains with actionable city-level planning scenarios.',
          officialUrl: 'https://www.sciencedirect.com/journal/sustainable-cities-and-society',
        },
      ],
      referenceInsights: [
        {
          journalName: 'Remote Sensing of Environment',
          citationCount: 8,
          sharePercent: 27,
          avgImpactFactor: '11.1',
          casQuartile: '中科院1区 Top',
          jcrQuartile: 'Q1',
          editorialNote:
            'Core foundational literature source in thermal remote sensing; strong reach target if multi-city validation is included.',
          officialUrl: 'https://www.sciencedirect.com/journal/remote-sensing-of-environment',
        },
        {
          journalName: 'Building and Environment',
          citationCount: 6,
          sharePercent: 20,
          avgImpactFactor: '7.1',
          casQuartile: '中科院1区 Top',
          jcrQuartile: 'Q1',
          editorialNote:
            'Frequently cited for urban morphology and microclimate modeling; high editorial alignment.',
          officialUrl: 'https://www.sciencedirect.com/journal/building-and-environment',
        },
        {
          journalName: 'Urban Climate',
          citationCount: 5,
          sharePercent: 17,
          avgImpactFactor: '6.0',
          casQuartile: '中科院2区',
          jcrQuartile: 'Q1',
          editorialNote:
            'High topical resonance for urban heat island and Local Climate Zone studies.',
          officialUrl: 'https://www.sciencedirect.com/journal/urban-climate',
        },
      ],
    };
  }

  return {
    generatedAt: today,
    strategySummary:
      '【示例预览 · 演示主题：多源遥感与机器学习城市热岛精细化建模】您的研究处于遥感科学、城市气候与 GeoAI 的高热交叉领域。以下为您按「🏆 冲刺顶刊 → 🎯 精准匹配 → 🛡️ 稳妥保底」三梯队排布了 9 本代表性期刊，您可直接体验梯队排序、官网直达、投稿核对清单与「已投排除」等全部交互。',
    inferredDisciplines: {
      primaryDisciplines: ['环境科学与生态学', '遥感与地理信息'],
      interdisciplinaryFocus: ['城市气候', '机器学习', '空间地理分析'],
    },
    journals: [
      {
        name: 'Remote Sensing of Environment',
        publisher: 'Elsevier',
        issn: '0034-4257',
        indexType: 'SCIE',
        journalPositioning: '主学科传统权威',
        submissionTier: '冲刺顶刊',
        coveredDisciplines: ['遥感与地理信息', '城市气候', '机器学习'],
        impactFactor: '11.1',
        casQuartile: '中科院1区 Top',
        jcrQuartile: 'Q1',
        reviewSpeed: '6–10 周',
        openAccess: '混合（支持免费订阅）',
        apcEstimate: '免费订阅 / OA 约 $4,100',
        matchScore: 93,
        matchReason:
          '遥感领域公认旗舰顶刊，高度青睐物理机制与机器学习融合的多源热红外遥感反演与建模研究。',
        rejectionMitigation:
          '建议补充跨城市迁移验证及与经典基线模型的消融对比，以通过严格的创新性初审。',
        submissionTips:
          '务必精心撰写 3–5 条 Highlights（每条 ≤85 字符），并补充地面气象站点实测精度验证。',
        officialUrl: 'https://www.sciencedirect.com/journal/remote-sensing-of-environment',
      },
      {
        name: 'ISPRS Journal of Photogrammetry and Remote Sensing',
        publisher: 'Elsevier',
        issn: '0924-2716',
        indexType: 'SCIE',
        journalPositioning: '主学科传统权威',
        submissionTier: '冲刺顶刊',
        coveredDisciplines: ['遥感与地理信息', '空间地理分析', '机器学习'],
        impactFactor: '10.6',
        casQuartile: '中科院1区 Top',
        jcrQuartile: 'Q1',
        reviewSpeed: '5–9 周',
        openAccess: '混合（支持免费订阅）',
        apcEstimate: '免费订阅 / OA 约 $3,900',
        matchScore: 91,
        matchReason:
          '地理空间深度学习与高分辨率城市遥感建模的顶级阵地，对算法框架创新和基准实验极为看重。',
        rejectionMitigation:
          '建议在正文中给出开源代码/样本说明及计算开销对比，满足方法学审稿人的可复现性要求。',
        submissionTips:
          '在摘要与 Cover Letter 中突出方法在多区域推广时的泛化能力，而非局限于单一城市案例。',
        officialUrl:
          'https://www.sciencedirect.com/journal/isprs-journal-of-photogrammetry-and-remote-sensing',
      },
      {
        name: 'Sustainable Cities and Society',
        publisher: 'Elsevier',
        issn: '2210-6707',
        indexType: 'SCIE',
        journalPositioning: '交叉/综合高契合',
        submissionTier: '冲刺顶刊',
        coveredDisciplines: ['城市气候', '环境科学与生态学', '空间地理分析'],
        impactFactor: '10.5',
        casQuartile: '中科院1区 Top',
        jcrQuartile: 'Q1',
        reviewSpeed: '4–8 周',
        openAccess: '混合（支持免费订阅）',
        apcEstimate: '免费订阅 / OA 约 $4,200',
        matchScore: 90,
        matchReason:
          '对城市热岛缓解建模与城市规划决策结合的交叉研究非常友好，影响力高且受众广。',
        rejectionMitigation:
          '讨论部分需将模型精度指标转化为可落地的城市绿地/规划降温政策建议，避免纯算法堆砌。',
        submissionTips:
          '建议制作一张信息密度清晰的 Graphical Abstract，直观展示多源数据融合与规划启示。',
        officialUrl: 'https://www.sciencedirect.com/journal/sustainable-cities-and-society',
      },
      {
        name: 'Building and Environment',
        publisher: 'Elsevier',
        issn: '0360-1323',
        indexType: 'SCIE',
        journalPositioning: '主学科传统权威',
        submissionTier: '精准匹配',
        coveredDisciplines: ['城市气候', '环境科学与生态学'],
        impactFactor: '7.1',
        casQuartile: '中科院1区 Top',
        jcrQuartile: 'Q1',
        reviewSpeed: '4–6 周',
        openAccess: '混合（支持免费订阅）',
        apcEstimate: '免费订阅 / OA 约 $4,000',
        matchScore: 95,
        matchReason:
          '建筑与城市微气候领域口碑极佳的 Top 期刊，与城市形态、热环境精细化建模主题契合度最高。',
        rejectionMitigation:
          '补充冬夏不同季节的敏感性分析及误差不确定性量化，能显著提升外审好评率。',
        submissionTips:
          '初投即注意高清图片规范（建议 300–500 DPI），并确保摘要结构紧凑、定量结果明确。',
        officialUrl: 'https://www.sciencedirect.com/journal/building-and-environment',
      },
      {
        name: 'Urban Climate',
        publisher: 'Elsevier',
        issn: '2212-0955',
        indexType: 'SCIE',
        journalPositioning: '交叉/综合高契合',
        submissionTier: '精准匹配',
        coveredDisciplines: ['城市气候', '遥感与地理信息', '环境科学与生态学'],
        impactFactor: '6.0',
        casQuartile: '中科院2区',
        jcrQuartile: 'Q1',
        reviewSpeed: '5–8 周',
        openAccess: '混合（支持免费订阅）',
        apcEstimate: '免费订阅 / OA 约 $3,300',
        matchScore: 94,
        matchReason:
          '专注城市气候学的垂直主流期刊，非常认可结合多源遥感与可解释机器学习的热岛机制研究。',
        rejectionMitigation:
          '使用 SHAP 等可解释性分析时，建议深入阐释背后的物理气候成因，避免只罗列特征排序。',
        submissionTips:
          '如研究涉及局地气候分区（LCZ），建议在引言与讨论中呼应期刊近年经典文献。',
        officialUrl: 'https://www.sciencedirect.com/journal/urban-climate',
      },
      {
        name: 'International Journal of Applied Earth Observation and Geoinformation',
        publisher: 'Elsevier',
        issn: '1569-8432',
        indexType: 'SCIE',
        journalPositioning: '交叉/综合高契合',
        submissionTier: '精准匹配',
        coveredDisciplines: ['遥感与地理信息', '空间地理分析', '机器学习'],
        impactFactor: '7.6',
        casQuartile: '中科院1区 Top',
        jcrQuartile: 'Q1',
        reviewSpeed: '4–7 周',
        openAccess: '纯 OA',
        apcEstimate: 'OA 约 $2,800',
        matchScore: 92,
        matchReason:
          '与 Landsat/Sentinel 等多源对地观测应用及智能解译工作流高度契合，审稿节奏较快。',
        rejectionMitigation:
          '需提前确认课题组 OA 版面费预算，并在正文中清晰展示空间交叉验证划分方式。',
        submissionTips:
          '支持 Elsevier 宽松初投格式（Your Paper Your Way），可快速进入技术审查。',
        officialUrl:
          'https://www.sciencedirect.com/journal/international-journal-of-applied-earth-observation-and-geoinformation',
      },
      {
        name: 'Ecological Indicators',
        publisher: 'Elsevier',
        issn: '1470-160X',
        indexType: 'SCIE',
        journalPositioning: '交叉/综合高契合',
        submissionTier: '稳妥保底',
        coveredDisciplines: ['环境科学与生态学', '空间地理分析'],
        impactFactor: '7.0',
        casQuartile: '中科院2区',
        jcrQuartile: 'Q1',
        reviewSpeed: '4–6 周',
        openAccess: '纯 OA',
        apcEstimate: 'OA 约 $2,900',
        matchScore: 86,
        matchReason:
          '长期发表生态环境与城市热环境时空指标评估文章，发文量稳健，审稿反馈通常较快。',
        rejectionMitigation:
          '建议将核心建模指标明确包装为可推广的城市热生态评估指标，紧扣期刊定位。',
        submissionTips:
          '引言部分重点突出指标构建意义与长期监测价值，减少纯算法公式推导篇幅。',
        officialUrl: 'https://www.sciencedirect.com/journal/ecological-indicators',
      },
      {
        name: 'GIScience & Remote Sensing',
        publisher: 'Taylor & Francis',
        issn: '1548-1603',
        indexType: 'SCIE',
        journalPositioning: '主学科传统权威',
        submissionTier: '稳妥保底',
        coveredDisciplines: ['遥感与地理信息', '空间地理分析'],
        impactFactor: '6.0',
        casQuartile: '中科院2区',
        jcrQuartile: 'Q1',
        reviewSpeed: '5–8 周',
        openAccess: '纯 OA',
        apcEstimate: 'OA 约 $2,400',
        matchScore: 85,
        matchReason:
          '口碑扎实的地理信息与遥感应用期刊，对遥感降尺度与空间机器学习研究审稿意见建设性强。',
        rejectionMitigation:
          '注意排查训练集与测试集的空间自相关泄漏问题，并在方法部分明确说明。',
        submissionTips:
          '地图配图务必规范包含指北针、比例尺及色盲友好的热力色带。',
        officialUrl: 'https://www.tandfonline.com/journals/tgrs20',
      },
      {
        name: 'Journal of Environmental Management',
        publisher: 'Elsevier',
        issn: '0301-4797',
        indexType: 'SCIE',
        journalPositioning: '交叉/综合高契合',
        submissionTier: '稳妥保底',
        coveredDisciplines: ['环境科学与生态学', '城市气候'],
        impactFactor: '8.0',
        casQuartile: '中科院2区 Top',
        jcrQuartile: 'Q1',
        reviewSpeed: '4–7 周',
        openAccess: '混合（支持免费订阅）',
        apcEstimate: '免费订阅 / OA 约 $3,800',
        matchScore: 84,
        matchReason:
          '环境管理领域涵盖面广、支持免费订阅发表，适合作为兼顾声誉与录用稳妥度的备选。',
        rejectionMitigation:
          '增加一小节面向城市热风险治理与环境管理部门的实操决策建议，契合编辑部偏好。',
        submissionTips:
          '初投系统上传时请确保 CRediT 作者贡献声明与 Data Availability 声明完整齐全。',
        officialUrl: 'https://www.sciencedirect.com/journal/journal-of-environmental-management',
      },
    ],
    specialIssues: [
      {
        title: 'GeoAI and Multi-Sensor Thermal Remote Sensing for Resilient Urban Climates',
        journalName: 'Urban Climate',
        publisher: 'Elsevier',
        indexType: 'SCIE',
        impactFactor: '6.0',
        casQuartile: '中科院2区',
        jcrQuartile: 'Q1',
        deadline: '请以官网最新截稿日为准',
        guestEditors: '期刊编委联合特刊方向（示例）',
        fitReason: '聚焦多源热红外遥感融合与可解释机器学习在韧性城市气候治理中的前沿应用。',
        rejectionMitigation: '重点呈现跨季节验证与可解释物理机制，避免纯黑盒预测。',
        officialUrl: 'https://www.sciencedirect.com/journal/urban-climate',
      },
      {
        title: 'High-Resolution Urban Thermal Mapping & Climate-Responsive Planning',
        journalName: 'Sustainable Cities and Society',
        publisher: 'Elsevier',
        indexType: 'SCIE',
        impactFactor: '10.5',
        casQuartile: '中科院1区 Top',
        jcrQuartile: 'Q1',
        deadline: '请以官网最新截稿日为准',
        guestEditors: '特刊编辑团队（示例）',
        fitReason: '若文稿结合了定量降温策略评估与城市空间规划建议，与该方向高度契合。',
        rejectionMitigation: '补充规划情景模拟结果，增强决策实用性。',
        officialUrl: 'https://www.sciencedirect.com/journal/sustainable-cities-and-society',
      },
    ],
    referenceInsights: [
      {
        journalName: 'Remote Sensing of Environment',
        citationCount: 8,
        sharePercent: 27,
        avgImpactFactor: '11.1',
        casQuartile: '中科院1区 Top',
        jcrQuartile: 'Q1',
        editorialNote: '热红外遥感核心方法学高频来源期刊，若有跨区域验证可作为冲刺首选。',
        officialUrl: 'https://www.sciencedirect.com/journal/remote-sensing-of-environment',
      },
      {
        journalName: 'Building and Environment',
        citationCount: 6,
        sharePercent: 20,
        avgImpactFactor: '7.1',
        casQuartile: '中科院1区 Top',
        jcrQuartile: 'Q1',
        editorialNote: '城市形态与微气候热环境研究的高频引用主力，与本文主题最为贴近。',
        officialUrl: 'https://www.sciencedirect.com/journal/building-and-environment',
      },
      {
        journalName: 'Urban Climate',
        citationCount: 5,
        sharePercent: 17,
        avgImpactFactor: '6.0',
        casQuartile: '中科院2区',
        jcrQuartile: 'Q1',
        editorialNote: '城市热岛与局地气候分区（LCZ）研究的垂直权威来源。',
        officialUrl: 'https://www.sciencedirect.com/journal/urban-climate',
      },
    ],
  };
}

/**
 * Zero-cost built-in demo Submission Format Checklist (6 categories, 16 items, 4 pre-checked)
 */
export function getDemoChecklist(lang: AppLanguage): JournalChecklistRecord {
  const isEn = lang === 'en';
  const now = new Date().toISOString();

  if (isEn) {
    return {
      journalName: 'Building and Environment (Demo)',
      officialUrl: 'https://www.sciencedirect.com/journal/building-and-environment',
      usedOfficialGuide: true,
      summaryNote:
        'Demo checklist showing how Paper Forest structures Elsevier Guide for Authors checks across 6 categories. Try checking off items or adding a custom reminder below!',
      updatedAt: now,
      items: [
        {
          id: 'demo_chk_1',
          categoryId: 'structure',
          title: 'Abstract concise and self-contained (typically <= 250–300 words)',
          detail: 'State problem, methods, main quantitative findings, and conclusion without citations.',
          sourceTag: 'official_guide',
          checked: true,
        },
        {
          id: 'demo_chk_2',
          categoryId: 'structure',
          title: 'Prepare 3–5 Highlights (<= 85 characters including spaces per bullet)',
          detail: 'Upload Highlights as a separate editable Word file required by Elsevier Editorial Manager.',
          sourceTag: 'official_guide',
          checked: true,
        },
        {
          id: 'demo_chk_3',
          categoryId: 'structure',
          title: 'Provide 4–6 specific Keywords avoiding generic abbreviations',
          detail: 'Confirm exact keyword count cap on the latest Guide for Authors page.',
          sourceTag: 'verify_official',
          checked: false,
        },
        {
          id: 'demo_chk_4',
          categoryId: 'blinding',
          title: 'Confirm Single-Blind vs. Double-Blind review policy before uploading',
          detail: 'Verify whether author names and affiliations must be separated into a standalone Title Page.',
          sourceTag: 'verify_official',
          checked: true,
        },
        {
          id: 'demo_chk_5',
          categoryId: 'blinding',
          title: 'Remove hidden author metadata from Word/PDF document properties',
          detail: 'Strip tracked changes, comments, and author identity from file properties if anonymized review applies.',
          sourceTag: 'official_guide',
          checked: false,
        },
        {
          id: 'demo_chk_6',
          categoryId: 'formatting',
          title: 'Submit editable Word (.docx) or LaTeX source with continuous line numbers',
          detail: 'Enable continuous line numbering and page numbers across the entire manuscript for peer review.',
          sourceTag: 'official_guide',
          checked: true,
        },
        {
          id: 'demo_chk_7',
          categoryId: 'formatting',
          title: 'Use clear standard section order & consistent 1.5 or double line spacing',
          detail: 'Introduction, Methodology, Results, Discussion, Conclusions, References; verify any journal-specific template.',
          sourceTag: 'verify_official',
          checked: false,
        },
        {
          id: 'demo_chk_8',
          categoryId: 'figures',
          title: 'Export high-resolution figures (TIFF/EPS/PDF, >= 300 DPI for color/halftones)',
          detail: 'Ensure axis labels, legends, and units remain crisp when scaled to single- or double-column width.',
          sourceTag: 'official_guide',
          checked: false,
        },
        {
          id: 'demo_chk_9',
          categoryId: 'figures',
          title: 'Format tables as editable text (not images) with numbered captions above',
          detail: 'Avoid vertical grid lines; place footnotes concisely directly below each table.',
          sourceTag: 'official_guide',
          checked: false,
        },
        {
          id: 'demo_chk_10',
          categoryId: 'figures',
          title: 'Package Supplementary Material cleanly and cite every S-table/S-figure in text',
          detail: 'Confirm allowed file formats and file-size ceiling for supplementary uploads.',
          sourceTag: 'verify_official',
          checked: false,
        },
        {
          id: 'demo_chk_11',
          categoryId: 'references',
          title: 'Check citation-reference 1:1 consistency & include valid DOIs',
          detail: 'Elsevier supports flexible formatting on initial submission ("Your Paper Your Way"), but every citation must match the reference list.',
          sourceTag: 'official_guide',
          checked: false,
        },
        {
          id: 'demo_chk_12',
          categoryId: 'references',
          title: 'Verify reference recency and formatting style for revision/final stage',
          detail: 'Double-check whether numbered or author-year style is expected upon acceptance.',
          sourceTag: 'verify_official',
          checked: false,
        },
        {
          id: 'demo_chk_13',
          categoryId: 'attachments',
          title: 'Prepare concise Cover Letter highlighting novelty & journal fit',
          detail: 'Confirm manuscript originality and that it is not under review elsewhere.',
          sourceTag: 'official_guide',
          checked: false,
        },
        {
          id: 'demo_chk_14',
          categoryId: 'attachments',
          title: 'Include CRediT Author Contribution Statement',
          detail: 'List standardized CRediT roles (Conceptualization, Methodology, Writing, etc.) for all authors.',
          sourceTag: 'official_guide',
          checked: false,
        },
        {
          id: 'demo_chk_15',
          categoryId: 'attachments',
          title: 'Complete Declaration of Competing Interest & Data Availability Statement',
          detail: 'Use Elsevier’s standard declaration form and state where data/code can be accessed.',
          sourceTag: 'official_guide',
          checked: false,
        },
        {
          id: 'demo_chk_16',
          categoryId: 'attachments',
          title: 'Add Generative AI & AI-Assisted Technologies Disclosure (if applicable)',
          detail: 'Confirm latest publisher wording if AI tools were used for language polishing.',
          sourceTag: 'verify_official',
          checked: false,
        },
      ],
    };
  }

  return {
    journalName: 'Building and Environment（示例演示）',
    officialUrl: 'https://www.sciencedirect.com/journal/building-and-environment',
    usedOfficialGuide: true,
    summaryNote:
      '【示例预览】展示按 6 大类拆解的 Elsevier 期刊投前核对清单，您可以直接点击下方复选框体验进度条变化与添加自定义项，所有操作均不会影响您的真实论文数据。',
    updatedAt: now,
    items: [
      {
        id: 'demo_chk_1',
        categoryId: 'structure',
        title: '摘要简明独立、包含定量结果（建议核对 250–300 词常规上限）',
        detail: '需完整涵盖研究背景、方法、核心定量发现与结论，摘要中不出现参考文献引用编号。',
        sourceTag: 'official_guide',
        checked: true,
      },
      {
        id: 'demo_chk_2',
        categoryId: 'structure',
        title: '单独准备 Highlights 文件（3–5 条要点，每条 ≤ 85 字符含空格）',
        detail: 'Elsevier 投稿系统要求将 Highlights 作为独立的可编辑 Word 文件上传。',
        sourceTag: 'official_guide',
        checked: true,
      },
      {
        id: 'demo_chk_3',
        categoryId: 'structure',
        title: '检查关键词数量（通常 4–6 个）与正文总字数建议',
        detail: '避免使用宽泛缩写，具体字数/关键词上限请以期刊最新投稿指南为准。',
        sourceTag: 'verify_official',
        checked: false,
      },
      {
        id: 'demo_chk_4',
        categoryId: 'blinding',
        title: '确认期刊采用单盲或双盲评审，按需拆分独立 Title Page',
        detail: '如涉及双盲评审，请将作者姓名、单位、通讯邮箱及基金项目移至独立 Title Page 文件。',
        sourceTag: 'verify_official',
        checked: true,
      },
      {
        id: 'demo_chk_5',
        categoryId: 'blinding',
        title: '清除 Word / PDF 文档属性中的作者元数据与修订批注',
        detail: '关闭修订模式并接受所有修改，避免在文件属性或致谢段落中意外泄露作者信息。',
        sourceTag: 'official_guide',
        checked: false,
      },
      {
        id: 'demo_chk_6',
        categoryId: 'formatting',
        title: '提交可编辑 Word（.docx）或 LaTeX 源文件，并开启连续行号与页码',
        detail: '连续行号与页码方便外审专家逐行定位意见，建议采用 1.5 倍或双倍行距。',
        sourceTag: 'official_guide',
        checked: true,
      },
      {
        id: 'demo_chk_7',
        categoryId: 'formatting',
        title: '核对标准章节顺序与字体字号统一性',
        detail: '按 Introduction → Methodology → Results → Discussion → Conclusions 顺序排列，确认是否需使用官方模板。',
        sourceTag: 'verify_official',
        checked: false,
      },
      {
        id: 'demo_chk_8',
        categoryId: 'figures',
        title: '导出高分辨率插图（TIFF/EPS/PDF，彩色/灰度图 ≥ 300 DPI）',
        detail: '确保坐标轴字号、图例、单位在缩放到单栏或双栏排版宽度后依然清晰锐利。',
        sourceTag: 'official_guide',
        checked: false,
      },
      {
        id: 'demo_chk_9',
        categoryId: 'figures',
        title: '表格采用可编辑三线表（切勿粘贴表格截图），表题置于表格上方',
        detail: '取消多余竖线，表格注释紧跟在表格底部并统一有效数字位数。',
        sourceTag: 'official_guide',
        checked: false,
      },
      {
        id: 'demo_chk_10',
        categoryId: 'figures',
        title: '整理 Supplementary 补充材料文件，确保正文与附录编号一一对应',
        detail: '请核对期刊允许的补充材料格式与单文件大小上限。',
        sourceTag: 'verify_official',
        checked: false,
      },
      {
        id: 'demo_chk_11',
        categoryId: 'references',
        title: '逐条核对正文引用与文末参考文献列表一一对应，补全 DOI',
        detail: 'Elsevier 支持初投宽松格式（Your Paper Your Way），但必须保证全篇体例一致且无错漏引。',
        sourceTag: 'official_guide',
        checked: false,
      },
      {
        id: 'demo_chk_12',
        categoryId: 'references',
        title: '确认最终返修阶段的参考文献引用风格与数量规范',
        detail: '留意期刊在返修或录用阶段对编号制或著者-出版年制的具体要求。',
        sourceTag: 'verify_official',
        checked: false,
      },
      {
        id: 'demo_chk_13',
        categoryId: 'attachments',
        title: '撰写简洁有力的 Cover Letter（突出创新点、与期刊契合度及原创声明）',
        detail: '声明稿件未一稿多投、全体作者已审阅同意，并可按需附推荐审稿人信息。',
        sourceTag: 'official_guide',
        checked: false,
      },
      {
        id: 'demo_chk_14',
        categoryId: 'attachments',
        title: '补充完整的 CRediT 作者贡献声明',
        detail: '按标准 CRediT 角色（Conceptualization, Methodology, Writing 等）逐位写明作者贡献。',
        sourceTag: 'official_guide',
        checked: false,
      },
      {
        id: 'demo_chk_15',
        categoryId: 'attachments',
        title: '准备利益冲突声明（Declaration of Competing Interest）与数据可用性声明',
        detail: '按 Elsevier 标准说明潜在利益冲突，并写明实验数据与代码的公开获取方式。',
        sourceTag: 'official_guide',
        checked: false,
      },
      {
        id: 'demo_chk_16',
        categoryId: 'attachments',
        title: '如使用了 AI 辅助润色，按期刊最新要求添加 AI 使用声明',
        detail: '请核对出版社当前对生成式 AI 工具披露的最新措辞模板。',
        sourceTag: 'verify_official',
        checked: false,
      },
    ],
  };
}
