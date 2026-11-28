import {
  ExamPaper,
  Question,
  SimilarQuestionVariant,
  TextbookExcerpt,
  Topic,
  TopicStudyNotes,
} from "@/lib/types";

/**
 * Static Showcase Demo Switch:
 * When true, all API calls resolve instantaneously using realistic local HKDSE F.4 Mock Data
 * with zero dependency on localhost:8000, ideal for GitHub Pages / Vercel static deployment.
 */
export const IS_STATIC_DEMO = true;

export const MOCK_PAPERS: ExamPaper[] = [
  {
    id: 101,
    title: "2025-26 F.4 Physics Uniform Test 1 (Mechanics & Heat)",
    subject: "Physics",
    exam_date: "2025-11-14T09:00:00Z",
    grade_or_term: "F.4 Term 1",
    total_marks: 25,
    scored_marks: 16.5,
    paper_pdf_path: null,
    marking_scheme_pdf_path: null,
    is_parsed: true,
    question_count: 2,
    created_at: "2025-11-15T10:00:00Z",
    updated_at: "2025-11-15T10:00:00Z",
  },
  {
    id: 102,
    title: "2025-26 F.4 Chemistry Quiz (Bonding & Mole Calculation)",
    subject: "Chemistry",
    exam_date: "2025-11-18T11:00:00Z",
    grade_or_term: "F.4 Term 1",
    total_marks: 20,
    scored_marks: 13.0,
    paper_pdf_path: null,
    marking_scheme_pdf_path: null,
    is_parsed: true,
    question_count: 2,
    created_at: "2025-11-19T14:00:00Z",
    updated_at: "2025-11-19T14:00:00Z",
  },
  {
    id: 103,
    title: "2025-26 F.4 ICT Mid-Term Assessment (Data Rep & Python)",
    subject: "ICT",
    exam_date: "2025-11-21T08:30:00Z",
    grade_or_term: "F.4 Term 1",
    total_marks: 30,
    scored_marks: 21.0,
    paper_pdf_path: null,
    marking_scheme_pdf_path: null,
    is_parsed: true,
    question_count: 2,
    created_at: "2025-11-22T16:00:00Z",
    updated_at: "2025-11-22T16:00:00Z",
  },
];

export const MOCK_TOPICS: Topic[] = [
  // Physics
  {
    id: 1,
    subject: "Physics",
    name: "Mechanics",
    code: "PHY-F4-MEC",
    parent_id: null,
    description: "Forces, Newton's Laws and Motion",
    question_count: 1,
    created_at: "2025-11-01T00:00:00Z",
  },
  {
    id: 2,
    subject: "Physics",
    name: "Force & Motion (Inclined Plane)",
    code: "PHY-F4-MEC-01",
    parent_id: 1,
    description: "Free-body diagrams and resolving weight components",
    question_count: 1,
    created_at: "2025-11-01T00:00:00Z",
  },
  {
    id: 3,
    subject: "Physics",
    name: "Heat and Gases",
    code: "PHY-F4-HEAT",
    parent_id: null,
    description: "Specific heat capacity and latent heat",
    question_count: 1,
    created_at: "2025-11-01T00:00:00Z",
  },
  // Chemistry
  {
    id: 4,
    subject: "Chemistry",
    name: "Microscopic World & Bonding",
    code: "CHEM-F4-BOND",
    parent_id: null,
    description: "Covalent bonding, electron diagrams, intermolecular forces",
    question_count: 1,
    created_at: "2025-11-01T00:00:00Z",
  },
  {
    id: 5,
    subject: "Chemistry",
    name: "Metals & Mole Calculation",
    code: "CHEM-F4-MOLE",
    parent_id: null,
    description: "Stoichiometry, reacting masses and percentage purity",
    question_count: 1,
    created_at: "2025-11-01T00:00:00Z",
  },
  // ICT
  {
    id: 6,
    subject: "ICT",
    name: "Information Processing (Data Representation)",
    code: "ICT-F4-DATA",
    parent_id: null,
    description: "Two's complement, binary arithmetic & overflow",
    question_count: 1,
    created_at: "2025-11-01T00:00:00Z",
  },
  {
    id: 7,
    subject: "ICT",
    name: "Basic Programming Concepts (1D Array)",
    code: "ICT-F4-PROG",
    parent_id: null,
    description: "Loops, linear search & boundary conditions",
    question_count: 1,
    created_at: "2025-11-01T00:00:00Z",
  },
];

export const MOCK_QUESTIONS: Question[] = [
  // Physics Q1
  {
    id: 1,
    paper_id: 101,
    paper_title: "2025-26 F.4 Physics Uniform Test 1 (Mechanics & Heat)",
    question_number: "Q1(a)",
    subject: "Physics",
    marks_allocated: 3,
    marks_obtained: 1,
    snapshot_img_path: "/demo/phy_q1_snapshot.svg",
    clean_question_md: `A block of mass $2.0\\ \\text{kg}$ is placed on a rough inclined plane making an angle $\\theta = 30^\\circ$ with the horizontal. The friction acting on the block by the plane is $4.2\\ \\text{N}$.

(a) Draw a labelled free-body diagram showing all forces acting on the block, and calculate the net force acting on the block along the slope. *(Take $g = 9.81\\ \\text{m s}^{-2}$)*`,
    student_attempt_md: `$$W_{\\parallel} = mg\\cos 30^\\circ = 2.0 \\times 9.81 \\times \\cos 30^\\circ = 17.0\\ \\text{N}$$

> ⚠️ **錯誤分水嶺**: 錯誤將重力沿斜面向下的分力寫成 $mg\\cos\\theta$（垂直於斜面的法向分力），導致後續 Net force 與加速度全部計錯！

Since friction $f = 4.2\\ \\text{N}$,
$$F_{\\text{net}} = 17.0 - 4.2 = 12.8\\ \\text{N}$$`,
    teacher_and_correction_md: `**老師紅筆批改**：
- 圖上將沿斜面的分量標為 $mg\\cos\\theta$，被紅筆打交叉 ❌ \`[-2]\`。
- 評語：*"Wrong component! Weight parallel to slope is $mg\\sin\\theta$."*

**卷面手寫訂正**：
$$W_{\\parallel} = mg\\sin 30^\\circ = 2.0 \\times 9.81 \\times 0.5 = 9.81\\ \\text{N}$$`,
    final_solution_md: `1. **Free-body diagram**: Normal reaction $R$ perpendicular to the slope, friction $f$ pointing up the slope, and weight $mg$ pointing vertically downwards. \`[1A]\`
2. **Component of weight along the slope**:
   $$W_{\\parallel} = mg\\sin 30^\\circ = 2.0 \\times 9.81 \\times \\sin 30^\\circ = 9.81\\ \\text{N}$$ \`[1M]\`
3. **Net force along the slope**:
   $$F_{\\text{net}} = W_{\\parallel} - f = 9.81 - 4.2 = 5.61\\ \\text{N}\\ (\\text{down the slope})$$ \`[1A]\``,
    error_diagnosis: "概念混淆：誤將重力沿斜面分量寫成 mg cos θ 而非 mg sin θ。",
    mastery_level: 3,
    review_count: 2,
    is_starred: true,
    diagrams: [
      {
        id: 11,
        question_id: 1,
        original_img_path: "/demo/phy_q1_diag_orig.svg",
        cleaned_img_path: null,
        cleaning_method: null,
        caption: "Figure 1.1: Block on rough inclined plane (θ = 30°)",
        order_index: 0,
        created_at: "2025-11-15T10:00:00Z",
      },
    ],
    topics: [MOCK_TOPICS[0], MOCK_TOPICS[1]],
    created_at: "2025-11-15T10:00:00Z",
    updated_at: "2025-11-15T10:00:00Z",
  },

  // Physics Q2
  {
    id: 2,
    paper_id: 101,
    paper_title: "2025-26 F.4 Physics Uniform Test 1 (Mechanics & Heat)",
    question_number: "Q2",
    subject: "Physics",
    marks_allocated: 4,
    marks_obtained: 2,
    snapshot_img_path: "/demo/phy_q2_snapshot.svg",
    clean_question_md: `$0.050\\ \\text{kg}$ of ice at $0^\\circ\\text{C}$ is added to $0.200\\ \\text{kg}$ of hot water at $80^\\circ\\text{C}$ in a well-insulated polystyrene cup. Assuming negligible heat loss to the surroundings, find the final temperature $T$ of the mixture.

*(Given: specific heat capacity of water $c = 4200\\ \\text{J kg}^{-1}\\ ^\\circ\\text{C}^{-1}$, specific latent heat of fusion of ice $l_f = 3.34 \\times 10^5\\ \\text{J kg}^{-1}$)*`,
    student_attempt_md: `By conservation of energy:
$$\\text{Heat lost by hot water} = \\text{Heat gained by ice}$$
$$0.200 \\times 4200 \\times (80 - T) = 0.050 \\times 3.34 \\times 10^5$$

> ⚠️ **錯誤分水嶺**: 漏算了「$0^\\circ\\text{C}$ 冰融化成 $0^\\circ\\text{C}$ 水後，再升溫至終溫 $T$」的顯熱吸收項 $m_{\\text{ice}} c (T - 0)$！

$$840(80 - T) = 16700 \\implies T = 60.1^\\circ\\text{C}$$`,
    teacher_and_correction_md: `**老師紅筆批改**：
- 能量守恆方程右邊打叉 ❌ \`[-2]\`，紅筆批註：*"Missing $+ m_{\\text{ice}} c (T - 0)$!"*

**卷面手寫訂正**：
$$0.2(4200)(80 - T) = 0.05(3.34 \\times 10^5) + 0.05(4200)(T - 0) \\implies T = 48.1^\\circ\\text{C}$$`,
    final_solution_md: `Let $T$ be the final temperature of the mixture.
By conservation of energy (Heat lost by hot water = Latent heat absorbed by ice + Sensible heat absorbed by melted ice):
$$m_w c (80 - T) = m_{\\text{ice}} l_f + m_{\\text{ice}} c (T - 0)$$ \`[1M]\`

Substitute the given values:
$$0.200 \\times 4200 \\times (80 - T) = 0.050 \\times 3.34 \\times 10^5 + 0.050 \\times 4200 \\times T$$ \`[1M]\`
$$67200 - 840T = 16700 + 210T$$
$$1050T = 50500 \\implies T = 48.1^\\circ\\text{C}$$ \`[1A + 1A]\``,
    error_diagnosis: "物理過程遺漏：漏算冰塊融化成 0 °C 水後繼續升溫至終溫 T 的吸熱過程。",
    mastery_level: 4,
    review_count: 1,
    is_starred: false,
    diagrams: [
      {
        id: 12,
        question_id: 2,
        original_img_path: "/demo/phy_q2_diag_orig.svg",
        cleaned_img_path: null,
        cleaning_method: null,
        caption: "Figure 2.1: Mixing ice and hot water in polystyrene cup",
        order_index: 0,
        created_at: "2025-11-15T10:00:00Z",
      },
    ],
    topics: [MOCK_TOPICS[2]],
    created_at: "2025-11-15T10:00:00Z",
    updated_at: "2025-11-15T10:00:00Z",
  },

  // Chemistry Q1
  {
    id: 3,
    paper_id: 102,
    paper_title: "2025-26 F.4 Chemistry Quiz (Bonding & Mole Calculation)",
    question_number: "Q1(b)",
    subject: "Chemistry",
    marks_allocated: 3,
    marks_obtained: 1,
    snapshot_img_path: "/demo/chem_q1_snapshot.svg",
    clean_question_md: `Ammonia ($\\ce{NH3}$) is a covalent compound at room temperature and pressure.

(a) Draw the electron diagram for an ammonia molecule, showing electrons in the **outermost shells only**.

(b) Explain why $\\ce{NH3}$ has a higher boiling point than methane ($\\ce{CH4}$), even though they have similar molecular masses.`,
    student_attempt_md: `(a) Drew 1 central $\\ce{N}$ atom sharing 3 pairs of electrons with 3 $\\ce{H}$ atoms, **without drawing the non-bonding electrons on $\\ce{N}$**.

> ⚠️ **錯誤分水嶺**: 畫共價分子電子點圖時，忽略了氮原子 (Group V) 最外層有 $5$ 粒電子，形成 $3$ 條單鍵後仍有 **1 對孤電子對 (Lone pair)**！

(b) $\\ce{NH3}$ has stronger covalent bonds than $\\ce{CH4}$.`,
    teacher_and_correction_md: `**老師紅筆批改**：
- (a) 氮原子上方被紅筆圈出虛線圓圈：\`Missing lone pair! -1\`
- (b) *"Boiling involves overcoming intermolecular forces, NOT covalent bonds! -1"*

**卷面手寫訂正**：
- $\\ce{N}$ is in Group V $\\rightarrow$ $5$ outermost $e^-$ ($3$ bond pairs + $1$ lone pair).
- $\\ce{NH3}$ molecules are held by **hydrogen bonds**, whereas $\\ce{CH4}$ has only weak van der Waals' forces.`,
    final_solution_md: `(a) Electron diagram of $\\ce{NH3}$:
- Central $\\ce{N}$ atom shares 1 pair of electrons with each of the 3 $\\ce{H}$ atoms, **and possesses 1 lone pair of electrons** (total 8 electrons in the outermost shell of $\\ce{N}$). \`[1A]\`

(b) Boiling point comparison:
- $\\ce{NH3}$ molecules are held together by strong **hydrogen bonds** between molecules, whereas $\\ce{CH4}$ molecules are held together by weak **van der Waals' forces** only. \`[1M]\`
- More energy is required to overcome the intermolecular forces in $\\ce{NH3}$ during boiling, hence $\\ce{NH3}$ has a higher boiling point. \`[1A]\``,
    error_diagnosis: "畫圖與微觀概念雙重失誤：電子點圖漏畫孤電子對 (Lone pair)，且誤將沸點與共價鍵強弱掛鉤。",
    mastery_level: 2,
    review_count: 3,
    is_starred: true,
    diagrams: [
      {
        id: 13,
        question_id: 3,
        original_img_path: "/demo/chem_q1_diag_orig.svg",
        cleaned_img_path: null,
        cleaning_method: null,
        caption: "Figure 3.1: Electron diagram (outermost shells) of NH₃",
        order_index: 0,
        created_at: "2025-11-19T14:00:00Z",
      },
    ],
    topics: [MOCK_TOPICS[3]],
    created_at: "2025-11-19T14:00:00Z",
    updated_at: "2025-11-19T14:00:00Z",
  },

  // Chemistry Q2
  {
    id: 4,
    paper_id: 102,
    paper_title: "2025-26 F.4 Chemistry Quiz (Bonding & Mole Calculation)",
    question_number: "Q2",
    subject: "Chemistry",
    marks_allocated: 3,
    marks_obtained: 1,
    snapshot_img_path: "/demo/chem_q2_snapshot.svg",
    clean_question_md: `A $5.00\\ \\text{g}$ sample of impure calcium carbonate ($\\ce{CaCO3}$) reacts completely with excess dilute hydrochloric acid ($\\ce{HCl}$). In the reaction, $0.080\\ \\text{mol}$ of $\\ce{HCl}$ is consumed. Assuming impurities do not react with the acid, calculate the percentage by mass of $\\ce{CaCO3}$ in the sample.

*(Relative atomic masses: $\\ce{C} = 12.0$, $\\ce{O} = 16.0$, $\\ce{Ca} = 40.1$)*`,
    student_attempt_md: `$$\\ce{CaCO3 + HCl -> CaCl2 + H2O + CO2 ^}$$

> ⚠️ **錯誤分水嶺**: 化學方程式未配平（漏了在 $\\ce{HCl}$ 前乘係數 $2$），導致直接把摩爾比當作 $1:1$！

$$\\text{Mole of } \\ce{CaCO3} = 0.080\\ \\text{mol}$$
$$\\text{Mass} = 0.080 \\times 100.1 = 8.01\\ \\text{g}$$`,
    teacher_and_correction_md: `**老師紅筆批改**：
- 紅筆在 $\\ce{HCl}$ 前插入大寫 \`2\`：\`Unbalanced equation! Mass 8.01 g > 5.00 g sample is impossible!\`

**卷面手寫訂正**：
- Balanced: $\\ce{CaCO3(s) + 2HCl(aq) -> CaCl2(aq) + H2O(l) + CO2(g) ^}$
- Mole ratio $\\ce{CaCO3} : \\ce{HCl} = 1 : 2 \\implies n(\\ce{CaCO3}) = 0.040\\ \\text{mol}$`,
    final_solution_md: `1. **Balanced chemical equation**:
   $$\\ce{CaCO3(s) + 2HCl(aq) -> CaCl2(aq) + H2O(l) + CO2(g) ^}$$ \`[1M]\`
2. **Number of moles of $\\ce{CaCO3}$ reacted**:
   $$n(\\ce{CaCO3}) = \\frac{1}{2} \\times n(\\ce{HCl}) = \\frac{0.080}{2} = 0.040\\ \\text{mol}$$ \`[1M]\`
3. **Percentage by mass of $\\ce{CaCO3}$**:
   $$\\text{Mass of } \\ce{CaCO3} = 0.040 \\times (40.1 + 12.0 + 3 \\times 16.0) = 0.040 \\times 100.1 = 4.004\\ \\text{g}$$
   $$\\%\\ \\text{by mass} = \\frac{4.004}{5.00} \\times 100\\% = 80.1\\%$$ \`[1A]\``,
    error_diagnosis: "化學計量學疏忽：方程式未配平（CaCO3 + 2HCl）導致摩爾比誤用為 1:1，甚至沒發現計算出的質量超過樣本總重。",
    mastery_level: 3,
    review_count: 1,
    is_starred: false,
    diagrams: [
      {
        id: 14,
        question_id: 4,
        original_img_path: "/demo/chem_q2_diag_orig.svg",
        cleaned_img_path: null,
        cleaning_method: null,
        caption: "Figure 4.1: Experimental setup for CaCO₃ + HCl gas collection",
        order_index: 0,
        created_at: "2025-11-19T14:00:00Z",
      },
    ],
    topics: [MOCK_TOPICS[4]],
    created_at: "2025-11-19T14:00:00Z",
    updated_at: "2025-11-19T14:00:00Z",
  },

  // ICT Q1
  {
    id: 5,
    paper_id: 103,
    paper_title: "2025-26 F.4 ICT Mid-Term Assessment (Data Rep & Python)",
    question_number: "Q1",
    subject: "ICT",
    marks_allocated: 3,
    marks_obtained: 1,
    snapshot_img_path: "/demo/ict_q1_snapshot.svg",
    clean_question_md: `Consider an 8-bit two's complement representation system.

(a) Represent the denary number $-53$ in 8-bit two's complement binary.
(b) Perform the binary addition $85 + 53$ using 8-bit two's complement arithmetic. State whether **overflow** occurs and explain your answer.`,
    student_attempt_md: `(a) $+53 = 0011\\ 0101_2 \\implies$ Flip & $+1$: $1100\\ 1011_2$ (Correct)

(b)
\`\`\`
  0101 0101  (+85)
+ 0011 0101  (+53)
-----------
  1000 1010  = 138
\`\`\`
Answer: Result is $138$, **no overflow occurs**.

> ⚠️ **錯誤分水嶺**: 忘記 8-bit Two's complement 最高位 (MSB) 是符號位 ($-128$)，最大正數只能表示到 $+127$！兩個正數相加得出 MSB 為 \`1\`（負數 $-118$），正正得負必為溢位 (Overflow)！`,
    teacher_and_correction_md: `**老師紅筆批改**：
- 在 \`1000 1010\` 的 MSB \`1\` 畫上紅圈 ❌：\`MSB is 1 (-118)! Overflow!\`

**卷面手寫訂正**：
- 8-bit two's complement range is $[-128, +127]$. Since $85 + 53 = 138 > 127$, overflow occurs.`,
    final_solution_md: `(a) $+53_{10} = 0011\\ 0101_2$. Inverting bits gives $1100\\ 1010_2$; adding $1$ gives **$1100\\ 1011_2$**. \`[1A]\`

(b) Binary addition:
$$0101\\ 0101_2 + 0011\\ 0101_2 = 1000\\ 1010_2$$ \`[1M]\`
- **Yes, overflow occurs.**
- **Explanation**: In 8-bit two's complement, the representable range is $-128$ to $+127$. Adding two positive numbers ($+85$ and $+53$) yields a result with MSB = \`1\` (representing $-118$), which exceeds the maximum positive limit ($+127$). \`[1A]\``,
    error_diagnosis: "數據表示盲區：忽略 8-bit 補碼的符號位與取值範圍上限 (+127)，誤將溢出後的 MSB=1 當作無符號正數 138。",
    mastery_level: 3,
    review_count: 2,
    is_starred: false,
    diagrams: [
      {
        id: 15,
        question_id: 5,
        original_img_path: "/demo/ict_q1_diag_orig.svg",
        cleaned_img_path: null,
        cleaning_method: null,
        caption: "Figure 5.1: 8-bit Two's Complement Register MSB Check",
        order_index: 0,
        created_at: "2025-11-22T16:00:00Z",
      },
    ],
    topics: [MOCK_TOPICS[5]],
    created_at: "2025-11-22T16:00:00Z",
    updated_at: "2025-11-22T16:00:00Z",
  },

  // ICT Q2
  {
    id: 6,
    paper_id: 103,
    paper_title: "2025-26 F.4 ICT Mid-Term Assessment (Data Rep & Python)",
    question_number: "Q2",
    subject: "ICT",
    marks_allocated: 3,
    marks_obtained: 1.5,
    snapshot_img_path: "/demo/ict_q2_snapshot.svg",
    clean_question_md: `An integer 1D array \`A\` of length $N$ (0-indexed: \`A[0]\` to \`A[N-1]\`) stores the ICT test scores of $N$ students.

Write a Python function or loop segment to count how many students scored **$50$ or above**, and store the result in \`count\`.`,
    student_attempt_md: `\`\`\`python
count = 0
for i in range(1, N + 1):
    if A[i] >= 50:
        count += 1
\`\`\`

> ⚠️ **錯誤分水嶺**: 典型的 **Off-by-one error (邊界差一錯誤)**！將 0-indexed 陣列當成從 \`1\` 開始遍歷，導致漏檢第 0 個元素 \`A[0]\`，並在最後一輪讀取 \`A[N]\` 觸發 \`IndexError: list index out of range\`！`,
    teacher_and_correction_md: `**老師紅筆批改**：
- 圈出 \`range(1, N + 1)\` ❌：\`Off-by-one! IndexError at A[N] & skipped A[0].\`

**卷面手寫訂正**：
- Python lists are 0-indexed (\`0\` to \`N - 1\`), so use \`range(0, N)\` or \`range(N)\`.`,
    final_solution_md: `\`\`\`python
count = 0                        # [1M] Initialize counter
for i in range(0, N):            # [1M] Correct 0-based boundary: 0 to N-1
    if A[i] >= 50:               # [1A] Correct condition (>= 50)
        count += 1
\`\`\``,
    error_diagnosis: "程式邊界錯誤 (Off-by-one)：混淆 0-indexed 陣列下標範圍，使用 range(1, N+1) 導致漏檢首項並發生越界異常。",
    mastery_level: 4,
    review_count: 1,
    is_starred: true,
    diagrams: [
      {
        id: 16,
        question_id: 6,
        original_img_path: "/demo/ict_q2_diag_orig.svg",
        cleaned_img_path: null,
        cleaning_method: null,
        caption: "Figure 6.1: 1D Array 0-based memory indexing diagram",
        order_index: 0,
        created_at: "2025-11-22T16:00:00Z",
      },
    ],
    topics: [MOCK_TOPICS[6]],
    created_at: "2025-11-22T16:00:00Z",
    updated_at: "2025-11-22T16:00:00Z",
  },
];

export const MOCK_CLEAN_DIAGRAMS: Record<number, string> = {
  11: "/demo/phy_q1_diag_clean.svg",
  12: "/demo/phy_q2_diag_clean.svg",
  13: "/demo/chem_q1_diag_clean.svg",
  14: "/demo/chem_q2_diag_clean.svg",
  15: "/demo/ict_q1_diag_clean.svg",
  16: "/demo/ict_q2_diag_clean.svg",
};

export const MOCK_TEXTBOOK_EXCERPTS: Record<string, TextbookExcerpt[]> = {
  Physics: [
    {
      book_title: "HKDSE Physics at Work Book 2 (Force & Motion)",
      page_number: 64,
      chapter: "Ch 3.2 Resolving Forces on an Inclined Plane",
      text: "For an object of mass $m$ on a slope inclined at angle $\\theta$ to the horizontal, the weight $mg$ can be resolved into two perpendicular components: **$mg\\sin\\theta$ parallel to the slope** (pulling the object downwards) and **$mg\\cos\\theta$ perpendicular to the slope** (balanced by the normal reaction $R$).",
      similarity_score: 0.96,
    },
    {
      book_title: "HKDSE Physics at Work Book 1 (Heat and Gases)",
      page_number: 89,
      chapter: "Ch 4.3 Specific Latent Heat of Fusion",
      text: "When ice at $0^\\circ\\text{C}$ is mixed with warm water, the total energy absorbed by the ice consists of two stages: (1) latent heat $E_1 = m_{\\text{ice}} l_f$ to melt completely into $0^\\circ\\text{C}$ water, and (2) sensible heat $E_2 = m_{\\text{ice}} c \\Delta T$ to warm up to the final equilibrium temperature $T$.",
      similarity_score: 0.94,
    },
  ],
  Chemistry: [
    {
      book_title: "HKDSE Chemistry: A Modern View Book 1B",
      page_number: 112,
      chapter: "Ch 8.3 Covalent Bonding & Electron Diagrams",
      text: "In drawing electron diagrams of covalent molecules such as $\\ce{NH3}$ or $\\ce{H2O}$, **all outermost shell electrons—including lone pairs (non-bonding electron pairs)—must be clearly shown**. Nitrogen (Group V) has 5 outermost electrons: 3 form bond pairs with $\\ce{H}$, leaving 1 lone pair.",
      similarity_score: 0.95,
    },
    {
      book_title: "HKDSE Chemistry: A Modern View Book 2",
      page_number: 45,
      chapter: "Ch 12.2 Stoichiometry & Reacting Masses",
      text: "Always write a **fully balanced chemical equation** before determining mole ratios. For the reaction of metal carbonates with dilute hydrochloric acid: $\\ce{CaCO3(s) + 2HCl(aq) -> CaCl2(aq) + H2O(l) + CO2(g) ^}$, the mole ratio of $\\ce{CaCO3}$ to $\\ce{HCl}$ is $1:2$.",
      similarity_score: 0.93,
    },
  ],
  ICT: [
    {
      book_title: "HKDSE ICT Core Book A (Information Processing)",
      page_number: 78,
      chapter: "Ch 3.4 Two's Complement & Overflow",
      text: "In an $n$-bit two's complement system, the representable integer range is $[-2^{n-1},\\ 2^{n-1} - 1]$. For $n=8$, the range is $[-128,\\ +127]$. **Overflow** occurs whenever two numbers of the same sign are added and the resulting sign bit (MSB) flips to the opposite sign.",
      similarity_score: 0.97,
    },
    {
      book_title: "HKDSE ICT Core Book C (Algorithm & Python)",
      page_number: 134,
      chapter: "Ch 6.1 1D Arrays & Loop Boundaries",
      text: "In Python and C-like languages, a 1D array of length $N$ uses **0-based indexing** from \`0\` to \`N - 1\`. Using `range(1, N + 1)` skips index \`0\` and triggers an `IndexError` when accessing `A[N]`.",
      similarity_score: 0.95,
    },
  ],
};

export const MOCK_SIMILAR_VARIANTS: Record<number, SimilarQuestionVariant> = {
  1: {
    variant_question_md: `A $3.5\\ \\text{kg}$ wooden crate slides down a rough ramp inclined at $\\theta = 25^\\circ$ to the horizontal. If the friction force is $6.0\\ \\text{N}$, find the acceleration of the crate down the ramp. *(Take $g = 9.81\\ \\text{m s}^{-2}$)*`,
    variant_solution_md: `1. Weight component down the slope:
   $$W_{\\parallel} = mg\\sin 25^\\circ = 3.5 \\times 9.81 \\times \\sin 25^\\circ = 14.51\\ \\text{N}$$ \`[1M]\`
2. Net force along slope:
   $$F_{\\text{net}} = 14.51 - 6.0 = 8.51\\ \\text{N}$$ \`[1M]\`
3. Acceleration:
   $$a = \\frac{F_{\\text{net}}}{m} = \\frac{8.51}{3.5} = 2.43\\ \\text{m s}^{-2}$$ \`[1A]\``,
    pedagogical_objective:
      "針對性訓練識別斜面重力分量 $mg\\sin\\theta$，並將結果進一步代入牛頓第二定律 $F_{\\text{net}}=ma$。",
  },
  2: {
    variant_question_md: `$0.10\\ \\text{kg}$ of ice at $0^\\circ\\text{C}$ is dropped into $0.40\\ \\text{kg}$ of water at $60^\\circ\\text{C}$. Find the final temperature $T$ of the water. *(Take $c = 4200\\ \\text{J kg}^{-1}\\ ^\\circ\\text{C}^{-1}$, $l_f = 3.34 \\times 10^5\\ \\text{J kg}^{-1}$)*`,
    variant_solution_md: `1. Energy balance:
   $$0.40 \\times 4200 \\times (60 - T) = 0.10 \\times 3.34 \\times 10^5 + 0.10 \\times 4200 \\times (T - 0)$$ \`[1M + 1M]\`
2. Solve for $T$:
   $$100800 - 1680T = 33400 + 420T \\implies 2100T = 67400 \\implies T = 32.1^\\circ\\text{C}$$ \`[1A]\``,
    pedagogical_objective: "強化多階段吸熱意識：熔解潛熱 $m l_f$ 必須加上熔化水升溫至終溫的顯熱 $m c T$。",
  },
  3: {
    variant_question_md: `Draw the electron diagram of a water molecule ($\\ce{H2O}$), showing electrons in the outermost shells only, and explain why $\\ce{H2O}$ is a liquid while $\\ce{H2S}$ is a gas at room temperature.`,
    variant_solution_md: `1. **Electron diagram**: Central $\\ce{O}$ atom shares 1 pair of electrons with each $\\ce{H}$ atom and has **2 lone pairs** of electrons. \`[1A]\`
2. **Boiling point explanation**: $\\ce{H2O}$ molecules are held together by strong **hydrogen bonds**, whereas $\\ce{H2S}$ molecules are held only by weaker **van der Waals' forces**. More energy is needed to separate $\\ce{H2O}$ molecules. \`[1M + 1A]\``,
    pedagogical_objective: "鞏固氧族元素共價化合物中「孤電子對」的繪畫習慣及氫鍵與分子間作用力的區分。",
  },
  4: {
    variant_question_md: `$2.40\\ \\text{g}$ of impure magnesium ribbon reacts completely with $0.160\\ \\text{mol}$ of dilute $\\ce{HCl}$ according to $\\ce{Mg(s) + 2HCl(aq) -> MgCl2(aq) + H2(g) ^}$. Calculate the percentage purity of magnesium. *($\\ce{Mg} = 24.3$)*`,
    variant_solution_md: `1. Mole of $\\ce{Mg}$ reacted:
   $$n(\\ce{Mg}) = \\frac{1}{2} \\times 0.160 = 0.080\\ \\text{mol}$$ \`[1M]\`
2. Mass & purity:
   $$\\text{Mass} = 0.080 \\times 24.3 = 1.944\\ \\text{g}$$ \`[1M]\`
   $$\\text{Purity} = \\frac{1.944}{2.40} \\times 100\\% = 81.0\\%$$ \`[1A]\``,
    pedagogical_objective: "檢驗配平方程式後按正確化學計量比 ($1:2$) 換算摩爾數並驗證結果合理性。",
  },
  5: {
    variant_question_md: `In an 8-bit two's complement system, compute $(-70) + (-65)$ in binary and determine whether overflow occurs.`,
    variant_solution_md: `1. $-70 = 1011\\ 1010_2$, $-65 = 1011\\ 1111_2$. \`[1M]\`
2. Addition: $1011\\ 1010_2 + 1011\\ 1111_2 = (1)\\ 0111\\ 1001_2$ (discarding carry-out, 8-bit result is $0111\\ 1001_2 = +121$). \`[1M]\`
3. **Yes, overflow occurs**, because adding two negative numbers produced a positive MSB (\`0\`), and $-135$ is below the minimum limit $-128$. \`[1A]\``,
    pedagogical_objective: "強化「負負得正」的補碼溢位判斷與 $[-128, +127]$ 範圍意識。",
  },
  6: {
    variant_question_md: `Given a 0-indexed Python list \`scores\` of length $N$, write a loop to find the **maximum score** without using the built-in \`max()\` function.`,
    variant_solution_md: `\`\`\`python
max_val = scores[0]              # [1M] Start from index 0
for i in range(1, len(scores)):  # [1M] Stop at len(scores)-1
    if scores[i] > max_val:      # [1A] Update max_val
        max_val = scores[i]
\`\`\``,
    pedagogical_objective: "訓練 0-indexed 陣列首項初始化與上界 `len(scores)` 的精確控制。",
  },
};

export function getMockTopicNotes(topic: Topic): TopicStudyNotes {
  const relatedQs = MOCK_QUESTIONS.filter((q) => q.topics.some((t) => t.id === topic.id));
  const questionListMd = relatedQs
    .map(
      (q, i) =>
        `${i + 1}. **[${q.question_number}]** ${q.error_diagnosis}\n   - 重點提示：${q.clean_question_md.split("\n")[0]}`
    )
    .join("\n\n");

  return {
    topic_id: topic.id,
    topic_name: topic.name,
    subject: topic.subject,
    question_count: relatedQs.length,
    notes_markdown: `# 📘 ${topic.name} 考前衝刺必備講義 (${topic.subject})

## 一、 核心定理與標準公式表 (Core Theorems & Formula Sheet)
- **Physical / Chemical / Algorithmic Principle**:
  - Physics: $W_{\\parallel} = mg\\sin\\theta$, $W_{\\perp} = mg\\cos\\theta$, $Q = mc\\Delta T + m l_f$.
  - Chemistry: Always draw **lone pairs** on central atoms; balance stoichiometric equations (e.g. $\\ce{CaCO3 + 2HCl -> CaCl2 + H2O + CO2 ^}$).
  - ICT: 8-bit Two's Complement range $[-128, +127]$; 0-indexed array bounds \`0\` to \`N - 1\`.

## 二、 我的高頻錯因避坑指南 (Pitfall Guide)
| ⚠️ 常見思維陷阱 | ❌ 我的典型錯誤 | ✅ 標準規範檢查準則 |
| :--- | :--- | :--- |
| 斜面分力混淆 | 誤用 $mg\\cos\\theta$ | 當 $\\theta \\to 0^\\circ$ 時斜面變平，下滑力必為 $0$，故必為 $\\sin\\theta$ |
| 潛熱與顯熱遺漏 | 僅計 $m l_f$ | 畫「溫度-狀態流程圖」：$0^\\circ\\text{C}\\ \\text{ice} \\to 0^\\circ\\text{C}\\ \\text{water} \\to T$ |
| 化學配平與孤電子對 | 漏畫 Lone pair / 係數 1:1 | 數清 Group 數與電子總數；檢查質量不應超過樣本原重 |
| 陣列越界與溢位 | \`range(1, N+1)\` / 忽略 MSB | Python 一律用 \`range(N)\`；同號相加異號必 Overflow |

## 三、 精選重溫考題清單 (Curated Redo Problems)
${questionListMd || "暫無該課題下的重溫題目。"}
`,
  };
}
