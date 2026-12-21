export type EcologyCategory =
  | 'landscape'
  | 'flora'
  | 'mammals'
  | 'birds'
  | 'herps';

export interface EcologyEntry {
  id: string;
  category: EcologyCategory;
  name: string;
  bopomofoDisplay: string;
  /** 支援全名與簡稱多組音節觸發，未來擴充物種只需新增資料即可免重編 Wasm */
  triggers: string[][];
  actionCode: string;
  altitudeBand: string;
  hint: string;
  loreText: string;
  isMainQuest?: boolean;
  /** 若為別名科普詞條（例如「娃娃魚」導向山椒魚科普），可指向主圖鑑條目 */
  aliasTargetId?: string;
}

export const CATEGORY_LABELS: Record<EcologyCategory, string> = {
  landscape: '山岳地景',
  flora: '高山植物與花間蝶',
  mammals: '山林哺乳獸類',
  birds: '玉山高山飛羽',
  herps: '兩棲與原生蛇類',
};

/** 全部 37 個台灣標準注音符號 + 4 個標記聲調（一聲陰平免調號） */
export const ALL_BOPOMOFO_SYMBOLS: readonly string[] = [
  'ㄅ', 'ㄆ', 'ㄇ', 'ㄈ', 'ㄉ', 'ㄊ', 'ㄋ', 'ㄌ',
  'ㄍ', 'ㄎ', 'ㄏ', 'ㄐ', 'ㄑ', 'ㄒ', 'ㄓ', 'ㄔ',
  'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ',
  'ㄧ', 'ㄨ', 'ㄩ',
  'ㄚ', 'ㄛ', 'ㄜ', 'ㄝ', 'ㄞ', 'ㄟ', 'ㄠ', 'ㄡ',
  'ㄢ', 'ㄣ', 'ㄤ', 'ㄥ', 'ㄦ',
  'ˊ', 'ˇ', 'ˋ', '˙',
];

/**
 * 玉山主峰登山沿線散落的 24 顆精選立體注音石印：
 * - 前 6 顆（主線前段，風口觀雲石台前）：ㄩ ㄣ ˊ ㄏ ㄞ ˇ -> 可拼「雲海」
 * - 中 6 顆（主線後段，石階與主峰前）：ㄖ ˋ ㄔ ㄨ ㄕ ㄢ -> 可拼「日出」「玉山」
 * - 餘 12 顆（依海拔林相分佈於神木、鐵杉、箭竹、杜鵑與溪谷旁）：ㄇ ㄉ ㄐ ㄧ ㄓ ㄅ ㄛ ㄊ ㄝ ㄟ ㄒ ㄥ
 *   -> 登山途中即可額外拼出神木、圓柏、杜鵑、鐵杉、箭竹、黑熊、帝雉、山椒魚、樹蛙、赤蛙、百步蛇等代表物種！
 * - 登頂完成「玉山」共鳴後觸發「全印覺醒」，自動解鎖全部 41 符自由拼出全圖鑑 27 組物種！
 */
export interface RunePlacementSpec {
  symbol: string;
  zone: 'main_early' | 'main_late' | 'flora_trail' | 'wildlife_trail';
  x: number;
  z: number;
  clue: string;
}

export const RUNE_PLACEMENTS: readonly RunePlacementSpec[] = [
  // === 主線前段（太魯閣峽谷車道 -> 合歡山武嶺公路 -> 觀雲石台，6 顆拼「雲海 ㄩㄣˊ ㄏㄞˇ」）===
  { symbol: 'ㄩ', zone: 'main_early', x:  20, z: 242, clue: '太魯閣峽谷起點峭壁車道側' },
  { symbol: 'ㄣ', zone: 'main_early', x:  14, z: 192, clue: '立霧溪大理石岩壁彎道' },
  { symbol: 'ˊ', zone: 'main_early', x: -24, z: 132, clue: '盤山出谷觀景彎道' },
  { symbol: 'ㄏ', zone: 'main_early', x: -16, z:  80, clue: '合歡山台14甲雲海大彎' },
  { symbol: 'ㄞ', zone: 'main_early', x:  38, z:  28, clue: '合歡山箭竹草坡稜線' },
  { symbol: 'ˇ', zone: 'main_early', x:  25, z: -12, clue: '合歡山武嶺 3,275m 觀雲石台前' },

  // === 主線後段（雪山冷杉黑森林 -> 雲霧石階 -> 3,952m 玉山主峰印台，6 顆拼「日出 ㄖˋ ㄔㄨ」「玉山 ㄩˋ ㄕㄢ」）===
  { symbol: 'ㄖ', zone: 'main_late', x:  -8, z: -56, clue: '雪山冷杉黑森林入口' },
  { symbol: 'ˋ', zone: 'main_late', x: -26, z: -96, clue: '黑森林幽靜巨木步道' },
  { symbol: 'ㄔ', zone: 'main_late', x: -32, z: -130, clue: '穿出黑森林・雲霧石階起點' },
  { symbol: 'ㄨ', zone: 'main_late', x: -18, z: -158, clue: '玉山風口碎石坡折返點' },
  { symbol: 'ㄕ', zone: 'main_late', x:  -6, z: -184, clue: '玉山主峰登頂前岩階' },
  { symbol: 'ㄢ', zone: 'main_late', x:   8, z: -196, clue: '3,952m 玉山主峰印台側畔' },

  // === 四大走廊棲地生態探索石印（12 顆，依真實棲地分佈於峽谷溪畔、合歡花坡、雪山黑森林）===
  { symbol: 'ㄇ', zone: 'flora_trail',    x: -36, z: -84, clue: '雪山黑森林千年冷檜巨木下' },
  { symbol: 'ㄊ', zone: 'flora_trail',    x: -10, z: -88, clue: '台灣鐵杉純林稜線' },
  { symbol: 'ㄝ', zone: 'flora_trail',    x:  34, z:  46, clue: '合歡山箭竹與鐵杉交界坡' },
  { symbol: 'ㄉ', zone: 'flora_trail',    x:  52, z:   4, clue: '合歡山玉山杜鵑花叢斜坡' },
  { symbol: 'ㄐ', zone: 'flora_trail',    x:  30, z:  -4, clue: '箭竹草原浪花高點' },
  { symbol: 'ㄧ', zone: 'flora_trail',    x:   2, z: 170, clue: '太魯閣潮濕岩壁一葉蘭棲地' },
  { symbol: 'ㄓ', zone: 'wildlife_trail', x:   6, z: -42, clue: '武嶺迷霧林緣帝雉足跡旁' },
  { symbol: 'ㄅ', zone: 'flora_trail',    x: -24, z: -146, clue: '玉山圓柏盤根巨岩旁' },
  { symbol: 'ㄛ', zone: 'flora_trail',    x: -18, z: -176, clue: '主峰西側風化古板岩台' },
  { symbol: 'ㄟ', zone: 'wildlife_trail', x: -38, z: -64, clue: '雪山黑森林深處黑熊棲地' },
  { symbol: 'ㄒ', zone: 'wildlife_trail', x: -16, z: 215, clue: '太魯閣立霧溪畔蛙鳴巨石旁' },
  { symbol: 'ㄥ', zone: 'wildlife_trail', x:  12, z: 224, clue: '峽谷溪風吹拂的岩台' },
];

/**
 * 第一章：玉山主峰篇 — 五大精選主題（共 27 組純玉山垂直海拔物種與地景詞條）
 * 未來新增第二章（雪山、合歡山、阿里山）或其他生物時，直接於此資料表擴充即可免重編 Wasm。
 */
export const TAIWAN_ECOLOGY_CATALOG: readonly EcologyEntry[] = [
  // ==================== 1. 山岳地景（3 主線）====================
  {
    id: 'cloud_sea',
    category: 'landscape',
    name: '玉山雲海',
    bopomofoDisplay: 'ㄩㄣˊ ㄏㄞˇ',
    triggers: [['ㄩㄣˊ', 'ㄏㄞˇ']],
    actionCode: 'CLEAR_FOG',
    altitudeBand: '2,000m – 3,200m',
    hint: '【主線一】站在風口「觀雲石台」，拼出山谷翻湧的「雲海」，便能撥雲見路、顯現通往主峰的步道石階。',
    loreText: '【山岳地景・玉山雲海】台灣中央山脈與玉山山脈受季風與地形抬升影響，午後常在海拔 2,000 至 3,200 公尺間匯聚壯闊雲瀑。雲霧散開之際，通往主峰的板岩石階便在稜線上緩緩浮現。',
    isMainQuest: true,
  },
  {
    id: 'sunrise',
    category: 'landscape',
    name: '中央山脈日出',
    bopomofoDisplay: 'ㄖˋ ㄔㄨ',
    triggers: [['ㄖˋ', 'ㄔㄨ']],
    actionCode: 'SUMMON_SUNRISE',
    altitudeBand: '3,400m – 3,952m',
    hint: '【主線二】踏上主峰稜線，拼出東方破曉的「日出」，為板岩與雲海染上金橘晨曦。',
    loreText: '【山岳地景・中央山脈晨曦】佇立海拔近四千公尺的玉山稜線東望太平洋，第一道金橘色曙光躍過中央山脈，將群峰板岩與滿谷雲海染成溫潤霞光。',
    isMainQuest: true,
  },
  {
    id: 'jade_peak',
    category: 'landscape',
    name: '玉山主峰',
    bopomofoDisplay: 'ㄩˋ ㄕㄢ',
    triggers: [['ㄩˋ', 'ㄕㄢ']],
    actionCode: 'AWAKEN_JADE_PEAK',
    altitudeBand: '3,952m',
    hint: '【主線終章】抵達 3,952 公尺主峰印台，拼出東北亞第一高峰之名「玉山」，觸發山靈共鳴與全印覺醒。',
    loreText: '【山岳地景・玉山主峰 3,952m】東北亞第一高峰，海拔 3,952 公尺。布農族稱之為 Pattonkan（石英閃耀之山），鄒族稱之為 Tungpu。峰頂由古板岩與變質砂岩構成，孕育從霧林到高山寒原的完整台灣垂直生態帶。',
    isMainQuest: true,
  },

  // ==================== 2. 高山植物與花間蝶（9 組）====================
  {
    id: 'yushan_juniper',
    category: 'flora',
    name: '玉山圓柏',
    bopomofoDisplay: 'ㄩㄢˊ ㄅㄛˊ',
    triggers: [['ㄩㄢˊ', 'ㄅㄛˊ']],
    actionCode: 'FLORA_BLOOM_JUNIPER',
    altitudeBand: '3,400m – 3,952m',
    hint: '台灣分布海拔最高的常綠針葉樹，常在三千五百公尺以上峭壁受強風雕琢成盤曲蒼勁的姿態（兩字）。',
    loreText: '【高山植物・玉山圓柏】台灣分布海拔最高的樹種。在避風山谷可長成高聳喬木，在玉山碎石稜線受凜冽強風與冰雪吹拂，化為匍匐盤根的天然雕塑，壽命可達數千年。',
  },
  {
    id: 'yushan_rhododendron',
    category: 'flora',
    name: '玉山杜鵑',
    bopomofoDisplay: 'ㄉㄨˋ ㄐㄩㄢ',
    triggers: [['ㄉㄨˋ', 'ㄐㄩㄢ']],
    actionCode: 'FLORA_BLOOM_AZALEA',
    altitudeBand: '2,800m – 3,800m',
    hint: '每年四、五月在高山箭竹坡與碎石峭壁間，綻放粉白相間花海的台灣特有高山花卉（兩字）。',
    loreText: '【高山植物・玉山杜鵑（森氏杜鵑）】台灣特有種高山常綠灌木，春季初綻時呈淡粉紅色，盛開後轉為潔白，花冠點綴紅褐色斑點，與蒼翠箭竹坡交織出百岳最柔美的春季風景。',
  },
  {
    id: 'taiwan_hemlock',
    category: 'flora',
    name: '台灣鐵杉',
    bopomofoDisplay: 'ㄊㄧㄝˇ ㄕㄢ',
    triggers: [['ㄊㄧㄝˇ', 'ㄕㄢ']],
    actionCode: 'FLORA_BLOOM_HEMLOCK',
    altitudeBand: '2,200m – 3,000m',
    hint: '海拔兩千五百公尺霧林帶中，樹冠如傘狀平展、姿態宛如潑墨國畫的針葉巨木（兩字）。',
    loreText: '【高山植物・台灣鐵杉】分布於雲霧繚繞的稜線與陡坡，枝條平展如華蓋，樹皮深褐龜裂。成片鐵杉純林在雲海襯托下蒼勁莊嚴，是台灣中海拔最具代表性的森林風景。',
  },
  {
    id: 'yushan_cane',
    category: 'flora',
    name: '玉山箭竹',
    bopomofoDisplay: 'ㄐㄧㄢˋ ㄓㄨˊ',
    triggers: [['ㄐㄧㄢˋ', 'ㄓㄨˊ']],
    actionCode: 'FLORA_BLOOM_BAMBOO',
    altitudeBand: '2,400m – 3,600m',
    hint: '如綠色毛毯般鋪滿高山向陽緩坡、隨山風翻湧如浪的矮生竹類（兩字）。',
    loreText: '【高山植物・玉山箭竹】台灣特有種高山竹類，地下莖盤結綿密、極耐風寒與火災，是穩固百岳坡地水土與孕育台灣水鹿、帝雉棲息覓食的綠色草原。',
  },
  {
    id: 'red_cypress',
    category: 'flora',
    name: '台灣紅檜',
    bopomofoDisplay: 'ㄏㄨㄥˊ ㄍㄨㄞˋ',
    triggers: [['ㄏㄨㄥˊ', 'ㄍㄨㄞˋ']],
    actionCode: 'FLORA_BLOOM_CYPRESS',
    altitudeBand: '1,800m – 2,600m',
    hint: '台灣霧林帶珍貴特有針葉樹，散發溫潤檜木清香，與扁柏並列台灣森林瑰寶（兩字）。',
    loreText: '【高山植物・台灣紅檜】台灣特有種巨木，樹皮薄而紅褐，喜生於潮濕多霧的山地坡谷。其材質耐腐、香氣淡雅，與台灣扁柏共同構成亞洲極為罕見的千年檜木霧林。',
  },
  {
    id: 'sacred_tree',
    category: 'flora',
    name: '千年神木',
    bopomofoDisplay: 'ㄕㄣˊ ㄇㄨˋ',
    triggers: [['ㄕㄣˊ', 'ㄇㄨˋ']],
    actionCode: 'LORE_FLORA_SACRED_TREE',
    altitudeBand: '2,000m – 2,700m',
    hint: '矗立塔塔加與霧林帶間、歷經千年風雨仍生機勃勃的巨樹統稱（兩字）。',
    loreText: '【高山植物・千年紅檜神木】台灣霧林帶孕育的紅檜與台灣扁柏歷經數千年風雨雷擊，枝幹蒼勁挺拔，根系緊緊守護著高山水土，見證島嶼數十個世紀的四季更迭。',
  },
  {
    id: 'taiwan_pleione',
    category: 'flora',
    name: '台灣一葉蘭',
    bopomofoDisplay: 'ㄧ ㄧㄝˋ ㄌㄢˊ',
    triggers: [['ㄧ', 'ㄧㄝˋ', 'ㄌㄢˊ'], ['ㄧㄝˋ', 'ㄌㄢˊ']],
    actionCode: 'FLORA_BLOOM_ORCHID',
    altitudeBand: '1,500m – 2,600m',
    hint: '附生於潮濕苔蘚岩壁上，春季僅抽出一片葉與一朵紫紅蘭花的台灣特有高山精靈（三字：一葉蘭）。',
    loreText: '【高山植物・台灣一葉蘭】台灣特有種落葉性蘭花，附生於雲霧帶潮濕的岩壁苔蘚間。冬季以球莖休眠，春日甦醒時綻放淡紫紅花朵，清麗高雅且極度仰賴原始潮濕林環境。',
  },
  {
    id: 'formosan_lily',
    category: 'flora',
    name: '台灣高山百合',
    bopomofoDisplay: 'ㄅㄞˇ ㄏㄜˊ',
    triggers: [['ㄅㄞˇ', 'ㄏㄜˊ']],
    actionCode: 'FLORA_BLOOM_LILY',
    altitudeBand: '1,800m – 3,300m',
    hint: '花瓣潔白、背面帶著紫紅條紋，號角般迎向高山陽光的台灣原生野花（兩字）。',
    loreText: '【高山植物・台灣百合】從海濱一直綻放到海拔三千公尺高山草坡的堅韌原生花朵。細長的喇叭狀白花背帶紫紅紋理，散發清香，象徵台灣土地強韌的生命力。',
  },
  {
    id: 'broad_tailed_swallowtail',
    category: 'flora',
    name: '台灣曙鳳蝶',
    bopomofoDisplay: 'ㄕㄨˋ ㄈㄥˋ ㄉㄧㄝˊ',
    triggers: [['ㄕㄨˋ', 'ㄈㄥˋ', 'ㄉㄧㄝˊ'], ['ㄈㄥˋ', 'ㄉㄧㄝˊ']],
    actionCode: 'FLORA_BLOOM_BUTTERFLY',
    altitudeBand: '2,000m – 3,000m',
    hint: '【花間點綴】翩飛於玉山杜鵑與高山花叢間，因後翅與腹部帶桃紅曙光斑紋而得名的台灣特有高山彩蝶（三字：曙鳳蝶／鳳蝶）。',
    loreText: '【高山花間・台灣曙鳳蝶】台灣特有種保育類高山鳳蝶，幼蟲以高山馬兜鈴為食，成蟲偏好在海拔兩千至三千公尺的高山杜鵑與野花間訪花吸蜜，黑絨雙翅映出如破曉般的桃紅光彩。',
  },

  // ==================== 3. 山林哺乳獸類（5 組）====================
  {
    id: 'formosan_black_bear',
    category: 'mammals',
    name: '台灣黑熊',
    bopomofoDisplay: 'ㄏㄟ ㄒㄩㄥˊ',
    triggers: [['ㄏㄟ', 'ㄒㄩㄥˊ']],
    actionCode: 'LORE_FAUNA_BEAR',
    altitudeBand: '1,500m – 3,500m',
    hint: '胸前有著醒目白色 V 字斑紋的台灣唯一原生熊類（兩字）。',
    loreText: '【山林獸類・台灣黑熊】台灣唯一原生熊類，胸前有著辨識度極高的白色 V 字斑紋。以殼斗科堅果、漿果與嫩葉為主食，性情謹慎，是台灣高山森林生態健康的重要指標。',
  },
  {
    id: 'formosan_sambar',
    category: 'mammals',
    name: '台灣水鹿',
    bopomofoDisplay: 'ㄕㄨㄟˇ ㄌㄨˋ',
    triggers: [['ㄕㄨㄟˇ', 'ㄌㄨˋ']],
    actionCode: 'LORE_FAUNA_DEER',
    altitudeBand: '2,000m – 3,600m',
    hint: '台灣體型最大的原生草食哺乳動物，清晨與黃昏常現身於玉山箭竹草坡與高山看天池畔（兩字）。',
    loreText: '【山林獸類・台灣水鹿】台灣特有亞種，雄鹿擁有三叉雄偉鹿角。過去曾瀕危，如今在高山箭竹草原與玉山、能高安東軍稜線上已能見到牠們從容覓食的優雅身影。',
  },
  {
    id: 'formosan_serow',
    category: 'mammals',
    name: '台灣長鬃山羊',
    bopomofoDisplay: 'ㄕㄢ ㄧㄤˊ',
    triggers: [['ㄕㄢ', 'ㄧㄤˊ']],
    actionCode: 'LORE_FAUNA_SEROW',
    altitudeBand: '1,800m – 3,900m',
    hint: '台灣唯一原生牛科動物，蹄部具彈性防滑構造，能在玉山近乎垂直的碎石峭壁上輕盈跳躍（兩字：山羊）。',
    loreText: '【山林獸類・台灣長鬃山羊】台灣特有種，又名台灣野山羊。牠們的偶蹄能緊扣陡峭板岩裂縫，常獨自佇立在玉山主峰碎石坡的雲霧崖壁上俯瞰群山。',
  },
  {
    id: 'reeves_muntjac',
    category: 'mammals',
    name: '台灣山羌',
    bopomofoDisplay: 'ㄕㄢ ㄑㄧㄤ',
    triggers: [['ㄕㄢ', 'ㄑㄧㄤ']],
    actionCode: 'LORE_FAUNA_MUNTJAC',
    altitudeBand: '1,000m – 3,000m',
    hint: '體型嬌小害羞、穿梭鐵杉與箭竹林底層，受驚時會發出如小狗吠叫聲的可愛鹿科動物（兩字）。',
    loreText: '【山林獸類・台灣山羌】台灣體型最小的鹿科動物，毛色溫暖栗褐、性情警覺溫順，清晨常在林道旁啃食嫩葉與落果，獨特的吠鳴聲是台灣中海拔森林的熟悉背景音。',
  },
  {
    id: 'clouded_leopard',
    category: 'mammals',
    name: '台灣雲豹',
    bopomofoDisplay: 'ㄩㄣˊ ㄅㄠˋ',
    triggers: [['ㄩㄣˊ', 'ㄅㄠˋ']],
    actionCode: 'LORE_FAUNA_LEOPARD',
    altitudeBand: '山林守護意象',
    hint: '曾被譽為台灣山林中最神秘優雅的貓科精靈，身披如雲朵般的斑紋（兩字）。',
    loreText: '【山林意象・台灣雲豹】台灣原生大型貓科動物，雖野外已數十年未見確切蹤跡，牠穿梭霧林的傳奇身影仍深深烙印在台灣山岳保育史中，提醒世人珍惜每一片原始山林。',
  },

  // ==================== 4. 玉山高山飛羽（4 組精選）====================
  {
    id: 'mikado_pheasant',
    category: 'birds',
    name: '台灣帝雉',
    bopomofoDisplay: 'ㄉㄧˋ ㄓˋ',
    triggers: [['ㄉㄧˋ', 'ㄓˋ']],
    actionCode: 'LORE_BIRD_MIKADO',
    altitudeBand: '2,000m – 3,200m',
    hint: '羽色紫藍深邃、尾羽黑白相間，常在迷霧林道優雅現身的千元鈔主角（兩字）。',
    loreText: '【玉山飛羽・台灣帝雉】學名黑長尾雉，台灣特有種。雄鳥羽色如絲絨藍黑、眼周赤紅，常於霧氣瀰漫的針葉林緣與箭竹坡悠然漫步，被譽為台灣高山「迷霧中的王者」。',
  },
  {
    id: 'white_whiskered_laughingthrush',
    category: 'birds',
    name: '金翼白眉',
    bopomofoDisplay: 'ㄐㄧㄣ ㄧˋ',
    triggers: [['ㄐㄧㄣ', 'ㄧˋ'], ['ㄅㄞˊ', 'ㄇㄟˊ']],
    actionCode: 'LORE_BIRD_LAUGHINGTHRUSH',
    altitudeBand: '2,200m – 3,700m',
    hint: '排雲山莊與箭竹林間最常見的高山畫眉，臉上有著明顯白色眉紋與鬍鬚、雙翼帶著金黃色澤（兩字：金翼／白眉）。',
    loreText: '【玉山飛羽・金翼白眉】台灣特有種高山畫眉，個性活潑不怕人，常成對在箭竹叢間跳躍並發出宏亮悅耳的「急－急－急」鳴聲。登山時切記不餵食，讓牠們保有自然覓食習性。',
  },
  {
    id: 'vinaceous_rosefinch',
    category: 'birds',
    name: '酒紅朱雀',
    bopomofoDisplay: 'ㄓㄨ ㄑㄩㄝˋ',
    triggers: [['ㄓㄨ', 'ㄑㄩㄝˋ'], ['ㄐㄧㄡˇ', 'ㄏㄨㄥˊ']],
    actionCode: 'LORE_BIRD_ROSEFINCH',
    altitudeBand: '2,500m – 3,900m',
    hint: '玉山高海拔碎石坡與圓柏叢中最耀眼的身影，雄鳥全身覆蓋如葡萄酒般的暗紅羽色（兩字：朱雀／酒紅）。',
    loreText: '【玉山飛羽・酒紅朱雀】台灣特有種高海拔雀鳥，是極少數能自在生活於海拔三千五百公尺以上圓柏與碎石帶的鳥類，雄鳥深紅羽色配白色眉線，在灰白板岩間格外動人。',
  },
  {
    id: 'taiwan_barbet',
    category: 'birds',
    name: '台灣五色鳥',
    bopomofoDisplay: 'ㄨˇ ㄙㄜˋ ㄋㄧㄠˇ',
    triggers: [['ㄨˇ', 'ㄙㄜˋ', 'ㄋㄧㄠˇ'], ['ㄨˇ', 'ㄙㄜˋ']],
    actionCode: 'LORE_BIRD_BARBET',
    altitudeBand: '低至中海拔林緣',
    hint: '羽色集綠、藍、黃、紅、黑五彩於一身，鳴聲如敲木魚般清脆「嘓、嘓、嘓」的山林花和尚（三字：五色鳥／五色）。',
    loreText: '【玉山飛羽・台灣五色鳥】台灣特有種擬啄木鳥，擅長在枯木樹幹鑿洞築巢。春夏之際林間迴盪著牠標誌性如敲擊木魚般的節奏鳴唱，是台灣山林最富辨識度的自然交響樂手。',
  },

  // ==================== 5. 兩棲與原生蛇類（6 組，含科普與正向禮讓保育）====================
  {
    id: 'taiwan_salamander',
    category: 'herps',
    name: '台灣山椒魚',
    bopomofoDisplay: 'ㄕㄢ ㄐㄧㄠ ㄩˊ',
    triggers: [
      ['ㄕㄢ', 'ㄐㄧㄠ', 'ㄩˊ'],
      ['ㄕㄢ', 'ㄐㄧㄠ'],
      ['ㄨㄚˊ', 'ㄨㄚˊ', 'ㄩˊ'],
      ['ㄨㄚˊ', 'ㄨㄚˊ'],
    ],
    actionCode: 'LORE_HERP_SALAMANDER',
    altitudeBand: '2,000m – 3,600m',
    hint: '冰河時期遺留於台灣高山潮濕石縫與溪源的珍貴兩棲精靈（可拼「山椒魚／山椒」，民間亦常親切以「娃娃魚」聯想）。',
    loreText: '【兩棲國寶・台灣山椒魚（冰河精靈科普）】台灣高山擁有五種特有種山椒魚（如阿里山、台灣、南湖山椒魚），是冰河時期南遷並留居台灣高海拔冷涼溪源與苔蘚石縫的珍貴有尾兩棲類。民間有時親切地將牠與大型「娃娃魚（大鯢）」聯想，其實台灣原生的是體長僅約 10 至 15 公分的袖珍冰河精靈山椒魚，對清澈水質極為敏感。',
  },
  {
    id: 'moltrecht_tree_frog',
    category: 'herps',
    name: '莫氏樹蛙',
    bopomofoDisplay: 'ㄕㄨˋ ㄨㄚ',
    triggers: [['ㄕㄨˋ', 'ㄨㄚ'], ['ㄇㄛˋ', 'ㄕˋ']],
    actionCode: 'LORE_HERP_TREE_FROG',
    altitudeBand: '1,000m – 2,500m',
    hint: '背部翠綠如嫩葉、虹膜與大腿內側帶著亮麗橘紅色的台灣特有種高山樹蛙（兩字：樹蛙）。',
    loreText: '【山澗兩棲・莫氏樹蛙】台灣特有種樹蛙，幾乎全年皆可在潮濕霧林帶的水窪與箭竹葉片間聽見牠響亮清脆的「呱－啊、呱－啊」合唱，是台灣山區夜色裡最生氣勃勃的合聲。',
  },
  {
    id: 'swinhoe_frog',
    category: 'herps',
    name: '斯文豪氏赤蛙',
    bopomofoDisplay: 'ㄔˋ ㄨㄚ',
    triggers: [['ㄔˋ', 'ㄨㄚ'], ['ㄑㄧㄥ', 'ㄨㄚ']],
    actionCode: 'LORE_HERP_SWINHOE_FROG',
    altitudeBand: '500m – 2,200m',
    hint: '棲息於清澈高山急流溪澗、叫聲清越宛如小鳥「啾！」一聲的台灣特有赤蛙（兩字：赤蛙／青蛙）。',
    loreText: '【山澗兩棲・斯文豪氏赤蛙】台灣特有種大型溪流蛙類，又稱「鳥蛙」。為了讓求偶聲穿透奔騰山澗水聲，牠演化出如鳥鳴般高頻清亮的「啾！」叫聲，常讓登山客忍不住抬頭尋找樹梢上的小鳥。',
  },
  {
    id: 'kikuchi_pit_viper',
    category: 'herps',
    name: '菊池氏龜殼花',
    bopomofoDisplay: 'ㄍㄨㄟ ㄎㄜˊ ㄏㄨㄚ',
    triggers: [['ㄍㄨㄟ', 'ㄎㄜˊ', 'ㄏㄨㄚ'], ['ㄐㄩˊ', 'ㄔˊ']],
    actionCode: 'LORE_HERP_KIKUCHI_VIPER',
    altitudeBand: '2,000m – 3,500m',
    hint: '台灣分布海拔最高的特有種原生蛇類，體型嬌小害羞，常在玉山箭竹坡陽光灑落的石塊上靜靜曬太陽（三字：龜殼花）。',
    loreText: '【原生蛇類・菊池氏龜殼花（共生保育）】台灣特有種高山蝮蛇，為台灣分布海拔最高的毒蛇，可達海拔 3,500 公尺的玉山與合歡山箭竹草坡。牠體型短胖溫馴、絕少主動攻擊人類，山徑偶遇時只需保持安全距離、安靜繞行禮讓，即可和平共享百岳之美。',
  },
  {
    id: 'hundred_pacer',
    category: 'herps',
    name: '百步蛇',
    bopomofoDisplay: 'ㄅㄞˇ ㄅㄨˋ ㄕㄜˊ',
    triggers: [['ㄅㄞˇ', 'ㄅㄨˋ', 'ㄕㄜˊ'], ['ㄅㄞˇ', 'ㄅㄨˋ']],
    actionCode: 'LORE_HERP_HUNDRED_PACER',
    altitudeBand: '中低海拔原始山林',
    hint: '體背披覆醒目幾何三角形菱紋、吻端微微上翹，在台灣山林人文與保育中極受敬重的原生蛇類（三字：百步蛇）。',
    loreText: '【原生蛇類・百步蛇（共生保育）】學名尖吻蝮，身披極具美感的對稱三角形幾何花紋，在台灣原住民族群（如排灣族、魯凱族）的傳統藝術與山林文化中備受敬重。牠性情沉穩且具護卵習性，屬珍貴稀有保育類動物，遇見時應遠觀尊重、切勿驚擾。',
  },
  {
    id: 'bamboo_pit_viper',
    category: 'herps',
    name: '赤尾青竹絲',
    bopomofoDisplay: 'ㄑㄧㄥ ㄓㄨˊ ㄙ',
    triggers: [['ㄑㄧㄥ', 'ㄓㄨˊ', 'ㄙ'], ['ㄔˋ', 'ㄨㄟˇ']],
    actionCode: 'LORE_HERP_BAMBOO_VIPER',
    altitudeBand: '低至中海拔溪澗竹林',
    hint: '通體翠綠融入竹葉與蕨叢、尾巴末端帶著磚紅色的台灣原生樹棲蛇類（三字：青竹絲／赤尾）。',
    loreText: '【原生蛇類・赤尾青竹絲（共生保育）】台灣原生樹棲蝮蛇，翠綠體色與磚紅尾尖讓牠完美融入溪畔灌叢與箭竹林間，以蛙類與小型齧齒動物為食，是調節山林生態平衡的重要成員。行經夜間山徑多留意腳步與樹枝、互不打擾即能安然共生。',
  },
];
