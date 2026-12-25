/**
 * Category ontology for the catalogue, modelled on Taobao's top-level departments.
 *
 * SKOS-style: each Concept has a stable id (notation), English and Chinese preferred
 * labels, a `broader` link to its parent, and a `query` — the Chinese search phrase
 * sent to Taobao for that category. Departments Taobao has that we cannot ship
 * internationally are listed in EXCLUDED with the reason, rather than silently dropped.
 */
export interface CategoryConcept {
  id: string;
  en: string;
  zh: string;
  broader: string | null;
  query: string;
  /** Short English hint shown under a department tile. */
  hint?: string;
  /** SKOS altLabel: other English words shoppers type for this concept (search suggestions). */
  alt?: string[];
  /** Pictogram key for a department (drawn as inline SVG by the storefront, see DEPT_ICONS in app.js). */
  icon?: string;
}

type Sub = [id: string, en: string, zh: string, query?: string];
type Dept = { id: string; icon: string; en: string; zh: string; hint: string; subs: Sub[] };

const DEPARTMENTS: Dept[] = [
  { id: 'women', icon: 'dress', en: "Women's clothing", zh: '女装', hint: 'Dresses, tops, jeans, coats', subs: [
    ['women-dresses', 'Dresses', '连衣裙'], ['women-tops', 'T-shirts and tops', 'T恤女'], ['women-blouses', 'Blouses and shirts', '衬衫女'],
    ['women-jeans', 'Jeans and trousers', '女裤 牛仔裤'], ['women-skirts', 'Skirts', '半身裙'], ['women-coats', 'Coats and jackets', '女外套'],
    ['women-knitwear', 'Knitwear', '毛衣女'], ['women-plus', 'Plus size', '大码女装'], ['women-sets', 'Matching sets', '女套装'],
  ] },
  { id: 'men', icon: 'shirt', en: "Men's clothing", zh: '男装', hint: 'T-shirts, shirts, jeans, jackets', subs: [
    ['men-tshirts', 'T-shirts', '男T恤'], ['men-shirts', 'Shirts', '男衬衫'], ['men-jeans', 'Jeans and trousers', '男裤 牛仔裤'],
    ['men-jackets', 'Jackets and coats', '男外套'], ['men-hoodies', 'Hoodies and sweatshirts', '男卫衣'], ['men-suits', 'Suits and blazers', '男西装'],
    ['men-tracksuits', 'Tracksuits', '男运动套装'], ['men-shorts', 'Shorts', '男短裤'],
  ] },
  { id: 'underwear', icon: 'sock', en: 'Underwear and nightwear', zh: '内衣', hint: 'Bras, pyjamas, socks', subs: [
    ['underwear-bras', 'Bras', '文胸'], ['underwear-women', "Women's underwear", '女士内裤'], ['underwear-men', "Men's underwear", '男士内裤'],
    ['underwear-pyjamas', 'Pyjamas and nightwear', '睡衣'], ['underwear-socks', 'Socks and tights', '袜子'], ['underwear-shapewear', 'Shapewear', '塑身衣'],
  ] },
  { id: 'shoes', icon: 'shoe', en: 'Shoes', zh: '鞋靴', hint: 'Trainers, heels, sandals, boots', subs: [
    ['shoes-women', "Women's shoes", '女鞋'], ['shoes-men', "Men's shoes", '男鞋'], ['shoes-trainers', 'Trainers', '运动鞋'],
    ['shoes-heels', 'Heels', '高跟鞋'], ['shoes-sandals', 'Sandals', '凉鞋'], ['shoes-boots', 'Boots', '靴子'], ['shoes-slippers', 'Slippers and slides', '拖鞋'],
    ['shoes-kids', "Kids' shoes", '童鞋'],
  ] },
  { id: 'bags', icon: 'bag', en: 'Bags and luggage', zh: '箱包', hint: 'Handbags, backpacks, suitcases', subs: [
    ['bags-handbags', 'Handbags', '女包'], ['bags-backpacks', 'Backpacks', '双肩包'], ['bags-crossbody', 'Crossbody bags', '斜挎包'],
    ['bags-wallets', 'Wallets and purses', '钱包'], ['bags-luggage', 'Suitcases', '行李箱'], ['bags-men', "Men's bags", '男包'],
  ] },
  { id: 'accessories', icon: 'watch', en: 'Jewellery, watches and accessories', zh: '配饰', hint: 'Jewellery, watches, sunglasses', subs: [
    ['acc-jewellery', 'Jewellery', '饰品 项链 耳环'], ['acc-watches', 'Watches', '手表'], ['acc-sunglasses', 'Sunglasses', '太阳镜'],
    ['acc-hats', 'Hats and caps', '帽子'], ['acc-belts', 'Belts', '皮带'], ['acc-hair', 'Hair accessories', '发饰'], ['acc-scarves', 'Scarves', '围巾'],
  ] },
  { id: 'beauty', icon: 'lipstick', en: 'Beauty, hair and wigs', zh: '美妆个护', hint: 'Wigs, makeup, skincare', subs: [
    ['beauty-wigs-human', 'Human hair wigs', '真人发假发'], ['beauty-wigs-lace', 'Lace front wigs', '蕾丝假发'], ['beauty-hair-bundles', 'Hair bundles and weaves', '真人发 发帘'],
    ['beauty-wigs-synthetic', 'Synthetic wigs', '化纤假发'], ['beauty-braiding', 'Braiding hair', '编发 辫子 接发'], ['beauty-makeup', 'Makeup', '彩妆'],
    ['beauty-skincare', 'Skincare', '护肤品'], ['beauty-tools', 'Beauty tools', '化妆刷 美容工具'], ['beauty-nails', 'Nails', '美甲'], ['beauty-haircare', 'Hair care and styling', '卷发棒 直发器'],
  ] },
  { id: 'phones', icon: 'phone', en: 'Phones and accessories', zh: '手机数码', hint: 'Cases, chargers, earbuds', subs: [
    ['phones-cases', 'Phone cases', '手机壳'], ['phones-chargers', 'Chargers and cables', '充电器 数据线'], ['phones-earbuds', 'Earbuds and headphones', '蓝牙耳机'],
    ['phones-powerbanks', 'Power banks', '充电宝'], ['phones-smartwatches', 'Smartwatches and rings', '智能手表'], ['phones-speakers', 'Speakers', '蓝牙音箱'],
    ['phones-holders', 'Holders and tripods', '手机支架 三脚架'], ['phones-protectors', 'Screen protectors', '钢化膜'],
  ] },
  { id: 'computers', icon: 'laptop', en: 'Computers and office', zh: '电脑办公', hint: 'Keyboards, storage, stationery', subs: [
    ['comp-keyboards', 'Keyboards and mice', '键盘鼠标'], ['comp-laptop-acc', 'Laptop accessories', '笔记本配件 电脑包'], ['comp-storage', 'USB drives and storage', 'U盘 移动硬盘'],
    ['comp-networking', 'Wi-Fi and networking', '路由器'], ['comp-projectors', 'Projectors', '投影仪'], ['comp-stationery', 'Stationery', '文具'], ['comp-office', 'Office supplies', '办公用品'],
  ] },
  { id: 'appliances', icon: 'blender', en: 'Home appliances', zh: '家电', hint: 'Blenders, fans, air fryers', subs: [
    ['app-kitchen', 'Kitchen appliances', '厨房小家电'], ['app-blenders', 'Blenders and juicers', '榨汁机'], ['app-airfryers', 'Air fryers', '空气炸锅'],
    ['app-fans', 'Fans', '风扇'], ['app-irons', 'Irons and steamers', '挂烫机 电熨斗'], ['app-hairdryers', 'Hair dryers', '吹风机'],
    ['app-cleaning', 'Vacuums and cleaning', '吸尘器'], ['app-personal', 'Shavers and personal care', '剃须刀'],
  ] },
  { id: 'home', icon: 'house', en: 'Home and living', zh: '家居家纺', hint: 'Bedding, storage, decor', subs: [
    ['home-bedding', 'Bedding', '床上用品'], ['home-curtains', 'Curtains', '窗帘'], ['home-storage', 'Storage and organisers', '收纳'],
    ['home-decor', 'Home decor', '家居饰品 摆件'], ['home-lighting', 'Lighting', '灯具 LED灯'], ['home-rugs', 'Rugs and mats', '地毯 地垫'],
    ['home-bathroom', 'Bathroom', '浴室用品'], ['home-cleaning', 'Cleaning supplies', '清洁用品'],
    // Sea freight is priced by volume, so furniture ships; flat-pack and folding pieces cost least.
    ['home-furniture', 'Furniture', '家具', '家具 椅子 桌子'],
  ] },
  { id: 'kitchen', icon: 'pot', en: 'Kitchen and dining', zh: '厨房餐饮', hint: 'Cookware, tableware, cups', subs: [
    ['kitchen-cookware', 'Pots and pans', '锅具'], ['kitchen-tableware', 'Plates and bowls', '餐具'], ['kitchen-tools', 'Kitchen tools', '厨房用品'],
    ['kitchen-cups', 'Cups and bottles', '水杯 保温杯'], ['kitchen-storage', 'Food storage', '保鲜盒'], ['kitchen-baking', 'Baking', '烘焙工具'],
  ] },
  { id: 'baby', icon: 'blocks', en: 'Baby, kids and toys', zh: '母婴玩具', hint: 'Baby clothes, toys, school bags', subs: [
    ['baby-clothes', 'Baby clothes', '婴儿衣服'], ['baby-kids-clothes', "Children's clothing", '童装'], ['baby-toys', 'Toys', '玩具'],
    ['baby-care', 'Baby care', '婴儿用品'], ['baby-feeding', 'Feeding', '奶瓶 婴儿餐具'], ['baby-school', 'School bags and supplies', '书包 文具'], ['baby-maternity', 'Maternity', '孕妇装'],
  ] },
  { id: 'sports', icon: 'ball', en: 'Sports and outdoors', zh: '运动户外', hint: 'Fitness, football, camping', subs: [
    ['sports-fitness', 'Fitness equipment', '健身器材'], ['sports-yoga', 'Yoga', '瑜伽'], ['sports-football', 'Football', '足球'],
    ['sports-cycling', 'Cycling', '骑行装备'], ['sports-camping', 'Camping', '露营装备'], ['sports-swimming', 'Swimwear', '泳衣'], ['sports-wear', 'Sportswear', '运动服'],
  ] },
  { id: 'auto', icon: 'car', en: 'Car and motorbike', zh: '汽车用品', hint: 'Car accessories, motorbike parts', subs: [
    ['auto-accessories', 'Car accessories', '汽车用品'], ['auto-electronics', 'Car electronics', '车载 行车记录仪'], ['auto-seat', 'Seat covers and mats', '汽车座套 脚垫'],
    ['auto-care', 'Car care', '洗车用品'], ['auto-motorbike', 'Motorbike accessories', '摩托车配件'], ['auto-lights', 'Car lights', '汽车灯'],
  ] },
  { id: 'tools', icon: 'wrench', en: 'Tools, DIY and solar', zh: '五金工具', hint: 'Power tools, solar lights', subs: [
    ['tools-power', 'Power tools', '电动工具'], ['tools-hand', 'Hand tools', '手动工具'], ['tools-electrical', 'Electrical', '电工电料'],
    ['tools-plumbing', 'Bathroom and plumbing fittings', '卫浴五金'], ['tools-security', 'Security cameras', '监控摄像头'],
  ] },
  { id: 'solar', icon: 'sun', en: 'Solar and power', zh: '太阳能光伏', hint: 'Panels, inverters, batteries, solar lights', subs: [
    ['solar-panels', 'Solar panels', '太阳能板 光伏板'], ['solar-inverters', 'Inverters', '逆变器 光伏逆变器'], ['solar-batteries', 'Lithium batteries', '锂电池 储能电池'],
    ['solar-kits', 'Complete home solar kits', '太阳能发电系统 家用'], ['solar-power-stations', 'Portable power stations', '户外移动电源 储能电源'], ['solar-controllers', 'Charge controllers', '太阳能控制器 MPPT'],
    ['solar-lights', 'Solar lights', '太阳能灯 路灯'], ['solar-pumps', 'Solar water pumps', '太阳能水泵'], ['solar-fans', 'Solar fans and fridges', '太阳能风扇 太阳能冰箱'],
    ['solar-cables', 'Cables, MC4 and mounting', '光伏线 MC4 支架'],
  ] },
  { id: 'agri', icon: 'sprout', en: 'Agricultural supplies', zh: '农资园艺', hint: 'Irrigation, poultry, greenhouse, aquaculture', subs: [
    ['agri-irrigation', 'Irrigation and drip systems', '滴灌 灌溉设备'], ['agri-sprayers', 'Knapsack sprayers', '喷雾器 背负式'], ['agri-greenhouse', 'Greenhouse film and shade nets', '大棚膜 遮阳网'],
    ['agri-poultry', 'Poultry equipment', '养鸡设备 饮水器 料槽'], ['agri-incubators', 'Egg incubators', '孵化器 孵蛋器'], ['agri-aquaculture', 'Fish farming and aerators', '增氧机 鱼塘设备'],
    ['agri-livestock', 'Livestock equipment', '养殖设备 畜牧'], ['agri-beekeeping', 'Beekeeping', '养蜂工具'], ['agri-garden-tools', 'Farm and garden hand tools', '农具 园艺工具'],
    ['agri-fencing', 'Fencing and netting', '围栏网 防鸟网'],
  ] },
  { id: 'farm-machinery', icon: 'tractor', en: 'Farm machinery', zh: '农业机械', hint: 'Tillers, pumps, mills, threshers', subs: [
    ['mach-tillers', 'Tillers and cultivators', '微耕机'], ['mach-water-pumps', 'Water pumps', '抽水泵 农用水泵'], ['mach-brush-cutters', 'Brush cutters and mowers', '割草机 打草机'],
    ['mach-threshers', 'Maize shellers and threshers', '玉米脱粒机 脱粒机'], ['mach-mills', 'Grain and feed mills', '粉碎机 饲料粉碎机'], ['mach-rice', 'Rice mills and hullers', '碾米机'],
    ['mach-oil-press', 'Oil presses', '榨油机'], ['mach-cassava', 'Cassava and food processing', '木薯加工机 切片机'], ['mach-power-sprayers', 'Motorised sprayers', '打药机 动力喷雾机'],
    ['mach-tractor-parts', 'Small tractors and parts', '小型拖拉机 配件'], ['mach-generators', 'Generators and engines', '发电机 柴油机'],
  ] },
  { id: 'pets', icon: 'paw', en: 'Pet supplies', zh: '宠物用品', hint: 'Dog and cat supplies', subs: [
    ['pets-dog', 'Dog supplies', '狗用品'], ['pets-cat', 'Cat supplies', '猫用品'], ['pets-beds', 'Pet beds', '宠物窝'], ['pets-aquarium', 'Aquarium', '水族用品'],
  ] },
  { id: 'gifts', icon: 'gift', en: 'Party, crafts and gifts', zh: '节庆礼品', hint: 'Party supplies, gifts', subs: [
    ['gifts-party', 'Party supplies', '派对用品'], ['gifts-crafts', 'Crafts and sewing', 'DIY手工'], ['gifts-gifts', 'Gifts', '礼品'],
    ['gifts-christmas', 'Christmas', '圣诞装饰'], ['gifts-wedding', 'Wedding', '婚庆用品'],
  ] },
];

/**
 * SKOS altLabels: words shoppers use that are not in the preferred English label,
 * so search suggestions can map "sneakers" to Trainers or "weave" to Hair bundles.
 */
const ALT_LABELS: Record<string, string[]> = {
  // Departments: the plain word a shopper types for the whole department ("kitchen", "phone", "hair"),
  // only where it clearly means that one department. More specific labels below still win.
  women: ['ladies', 'womenswear'], men: ['menswear'], underwear: ['underwear', 'nightwear'], shoes: ['footwear'],
  bags: ['bag'], accessories: ['accessories'], beauty: ['hair', 'beauty', 'cosmetics'],
  phones: ['phone', 'mobile', 'smartphone'], computers: ['computer', 'laptop'], appliances: ['appliances'],
  home: ['home', 'homeware'], kitchen: ['kitchen', 'dining'], baby: ['baby', 'kids', 'children'],
  sports: ['sports', 'outdoors'], auto: ['car', 'motorbike', 'motorcycle'], tools: ['tools', 'diy'], solar: ['solar'],
  agri: ['agriculture', 'farming'], 'farm-machinery': ['machinery', 'farm machine'], pets: ['pet', 'dog', 'cat'],
  gifts: ['gift', 'party', 'craft'],
  'women-dresses': ['gown', 'maxi'], 'women-jeans': ['pants', 'leggings'], 'men-jeans': ['pants', 'chinos'],
  'men-hoodies': ['jumper', 'sweater'], 'men-tshirts': ['tee', 'polo'], 'men-suits': ['tuxedo'],
  'underwear-bras': ['lingerie', 'bralette'], 'underwear-pyjamas': ['pajamas', 'robe'],
  'shoes-trainers': ['sneakers', 'running shoes'], 'shoes-slippers': ['sliders', 'flip flops'], 'shoes-heels': ['stilettos', 'pumps'],
  'bags-luggage': ['luggage', 'travel bag'], 'bags-backpacks': ['rucksack', 'school bag'], 'bags-wallets': ['card holder'],
  'acc-jewellery': ['jewelry', 'necklace', 'earrings', 'bracelet', 'ring'], 'acc-sunglasses': ['shades'],
  'beauty-wigs-human': ['wig', 'frontal', 'bob wig'], 'beauty-wigs-lace': ['wig', 'closure', 'frontal', 'lace wig', 'lace frontal'], 'beauty-wigs-synthetic': ['wig'],
  'beauty-hair-bundles': ['weave', 'bundles', 'extensions'], 'beauty-braiding': ['braids', 'crochet hair', 'locs', 'extensions'],
  'beauty-makeup': ['lipstick', 'foundation', 'lashes'], 'beauty-skincare': ['serum', 'moisturiser', 'moisturizer', 'face cream'],
  'beauty-haircare': ['curling iron', 'straightener', 'flat iron'], 'beauty-nails': ['press on nails', 'gel polish'],
  'phones-cases': ['phone cover', 'iphone case'], 'phones-chargers': ['charger', 'usb cable', 'type c'], 'phones-earbuds': ['airpods', 'headset', 'bluetooth'],
  'phones-powerbanks': ['portable charger'], 'phones-smartwatches': ['fitness tracker', 'smart ring'], 'phones-holders': ['selfie stick', 'ring light'],
  'comp-keyboards': ['mouse'], 'comp-storage': ['flash drive', 'hard drive', 'ssd', 'memory card'], 'comp-networking': ['router', 'wifi'],
  'app-kitchen': ['kettle', 'rice cooker', 'microwave'], 'app-blenders': ['blender', 'juicer', 'mixer'], 'app-cleaning': ['vacuum cleaner', 'mop'],
  'shoes-kids': ['baby shoes', 'kids shoes', 'children shoes', 'school shoes', 'toddler shoes'],
  'home-furniture': ['furniture', 'sofa', 'chair', 'office chair', 'gaming chair', 'table', 'desk', 'wardrobe', 'shelf', 'bookshelf', 'bed frame'],
  'home-bedding': ['bedsheet', 'duvet', 'pillow'], 'home-lighting': ['led', 'lamp', 'bulb'], 'home-rugs': ['carpet', 'doormat'],
  'kitchen-cookware': ['frying pan', 'wok', 'pot', 'cookware'], 'comp-laptop-acc': ['laptop bag', 'laptop stand'],
  'acc-hair': ['hair clip', 'scrunchie', 'headband'], 'agri-garden-tools': ['farm tools', 'garden tools'], 'kitchen-cups': ['flask', 'tumbler', 'water bottle'],
  'baby-toys': ['lego', 'doll', 'puzzle'], 'baby-care': ['nappies', 'diapers', 'stroller', 'pram'],
  'sports-fitness': ['gym', 'dumbbells', 'treadmill'], 'sports-football': ['soccer', 'jersey', 'boots'], 'sports-cycling': ['bicycle', 'bike'],
  'auto-electronics': ['dash cam', 'dashcam', 'car charger'], 'tools-security': ['cctv', 'camera', 'doorbell'], 'tools-power': ['drill', 'grinder'],
  'solar-panels': ['pv', 'photovoltaic'], 'solar-batteries': ['lifepo4', 'battery'], 'solar-power-stations': ['generator', 'ups'],
  'solar-controllers': ['mppt', 'pwm'], 'solar-pumps': ['borehole pump', 'submersible pump'],
  'agri-poultry': ['chicken', 'drinker', 'feeder', 'broiler'], 'agri-incubators': ['hatchery', 'eggs'], 'agri-aquaculture': ['fish pond', 'aerator', 'tilapia'],
  'agri-irrigation': ['drip', 'sprinkler', 'hose'], 'mach-water-pumps': ['irrigation pump', 'borehole'], 'mach-mills': ['hammer mill', 'grinder'],
  'mach-threshers': ['maize sheller', 'corn sheller'], 'mach-generators': ['diesel engine', 'genset'], 'mach-tillers': ['rotavator', 'power tiller'],
  'pets-dog': ['dog collar', 'leash'], 'pets-cat': ['litter', 'cat tree'], 'gifts-party': ['balloons', 'birthday'],
};

/** Taobao departments we leave out, and why. */
export const EXCLUDED = [
  { zh: '生鲜 / 食品', en: 'Fresh food and groceries', reason: 'perishable and restricted by customs' },
  { zh: '鲜花 / 绿植', en: 'Flowers and live plants', reason: 'plant health rules' },
  { zh: '种子 / 种苗', en: 'Seeds and seedlings', reason: 'plant health rules and import permits' },
  { zh: '农药 / 化肥 / 饲料', en: 'Pesticides, fertiliser and animal feed', reason: 'hazardous or permit-only imports' },
  { zh: '医药 / 保健品', en: 'Medicines and supplements', reason: 'regulated imports' },
  { zh: '卡券 / 本地生活', en: 'Vouchers and local services', reason: 'only usable in China' },
  { zh: '二手车 / 整车', en: 'Vehicles', reason: 'not parcel freight' },
  { zh: '游戏点卡 / 虚拟', en: 'Game top-ups and virtual goods', reason: 'China accounts only' },
];

export const CATEGORIES: CategoryConcept[] = DEPARTMENTS.flatMap((d) => [
  { id: d.id, en: d.en, zh: d.zh, broader: null, query: d.zh, hint: d.hint, alt: ALT_LABELS[d.id], icon: d.icon },
  ...d.subs.map(([id, en, zh, query]) => ({ id, en, zh, broader: d.id, query: query ?? zh, alt: ALT_LABELS[id] })),
]);

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function category(id: string): CategoryConcept | undefined {
  return BY_ID.get(id);
}

export function narrower(id: string): CategoryConcept[] {
  return CATEGORIES.filter((c) => c.broader === id);
}

/** A shopper's (already Chinese) search scoped to one concept: its Chinese label narrows the
 *  single Taobao search, so searching inside a department costs no extra call. */
export function scopedQuery(c: CategoryConcept, queryZh: string): string {
  const q = queryZh.trim();
  return q.includes(c.zh) ? q : `${c.zh} ${q}`;
}

/** Tree for menus: departments with their subcategories. */
export function tree() {
  return CATEGORIES.filter((c) => !c.broader).map((d) => ({
    id: d.id,
    en: d.en,
    zh: d.zh,
    hint: d.hint,
    icon: d.icon,
    alt: d.alt,
    featured: HOME_ROWS.includes(d.id) || undefined,
    children: narrower(d.id).map((c) => ({ id: c.id, en: c.en, zh: c.zh, alt: c.alt, featured: HOME_ROWS.includes(c.id) || undefined })),
  }));
}

/** Featured concepts: shown as product rows on the home page and offered when a search finds nothing. */
export const HOME_ROWS = ['beauty-wigs-human', 'phones', 'solar', 'women', 'appliances', 'agri', 'shoes', 'home'];
