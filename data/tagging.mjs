// Keyword rules that tag a supplied question with a syllabus topic. First match wins.
// A question no rule matches is stored UNTAGGED (topic_code NULL) and shown as a coverage gap;
// it is never given a guessed topic. Edit/add rules here, then run `npm run db:questions`.
export const RULES = [
  [/cat(egory)? ?[xyz]\b|effluent/i, '14.2.5'],
  [/\bmsds\b|\bsds\b|mercaptan|caustic soda/i, '14.2.4'],
  [/gas change|propane|butane/i, '14.2.6/14.2.7'],
  [/\bvoc\b|vapou?r (loss|emission|return)|nap?htha/i, '14.2.3'],
  [/class ?7|radioactive|spillage schedule|fire schedule/i, '14.1.1'],
  [/liquif|dynamic separation|lime ?wash/i, '14.1.2'],
  [/lifting wire|condemn|stealer plate/i, '12.2.2'],
  [/angle of loll|gz curve|permeability/i, '14.5'],
  [/grain|\bdoa\b|shifting board|\bvhm\b|volumetric heel|document of authori/i, '14.1.3'],
  [/fumigat|phosphine|pest control/i, '14.3'],
  [/\blng\b|\blpg\b|\bigc\b|gas carrier|gas tanker|marvs|re-?liquef|boil.?off|type [abc] tank|membrane|deepwell|mollier|sigtto|define gas|primary barrier|reliquef|critical temp/i, '14.2.6/14.2.7'],
  [/(annex.?(ii|2)\b.*(discharge|criteria|wash))|(chemical.*tank (clean|wash))|pre.?wash/i, '14.2.5'],
  [/chemical|\bibc\b|\bbch\b|\bp ?& ?a manual|\bpa manual|annex.?(ii|2)\b|categor(y|ies) [xyz]|padding|odmcs|polymeri[sz]|tank coating|\bvecs\b/i, '14.2.4'],
  [/isgott|ship.?shore|ship to shore/i, '14.2.2'],
  [/\bcow\b|crude oil wash|\big\b|inert gas|inerting|purging|gas free|pv (valve|breaker)|\bhvv\b|mast riser|pump ?room|\bslop\b|segregated ballast|clean ballast|dirty ballast|\borb\b|oil record|\biopp\b|sopep|marpol annex ?(i|1)\b|framo|static|pyrophoric|flash point|man entry|enclosed space|deck seal|explosimeter|tank ?scope|draeger|o2 analy|oxygen analy|venting|cargo line|sea chest|crude|naphtha|gasoline|petrol|tanker|cargo tank|load(ing)? rate|loading .*grades|\bodme?\b/i, '14.2.3'],
  [/pour point|reid|spiked|sour crude|flammability|flammable limit|\btlv\b|ring main|eductor|cargo pump|performance curve/i, '14.2.1'],
  [/\bastm\b|wedge|ullage|\bwrf\b|\bvcf\b|\bobq\b|density at 15|tanker calculation/i, '14.4.2'],
  [/draft survey|draught survey|arrival draft|displacement|\bdwt\b|deadweight|max(imum)? cargo|constant\b/i, '14.4.1'],
  [/imdg|dangerous (goods|cargo)|\bdg\b|segregation|\bems\b|mfag|explosive|class [1-9]\b|magazine|limited (and expected )?quantit|shipper'?s? declaration|polymeri|marine pollutant|stowage categor/i, '14.1.1'],
  [/imsbc|angle of repose|\baor\b|\btml\b|\bfmp\b|flow moisture|moisture|bulk carrier|bulk cargo|solid bulk|\bcoal\b|iron ore|\bdri\b|\bhbi\b|bauxite|\burea\b|sulphur|concentrate|nickel|liquef|block loading|alternate hold|\bblu\b|solas chapter 12|solas ch(apter|\.)? ?xii|high density|low density|load density|stowage factor|wet shift|dry shift|wet base|cargo hold entry|aframax|cape ?siz/i, '14.1.2'],
  [/timber|\bwna\b|lumber|\blog\b cargo/i, '12.1.1'],
  [/heavy lift|hvy lift|heavy cargo/i, '12.1.2'],
  [/mate'?s? r(e)?c(ei)?pt|bill of lading|\bb\/?l\b|\bbol\b|charter ?part|note of protest|multimodal|boat note|\btally|notary|cargo shortage|cargo manifest|through b|open bill|general average|letter of indemnity|\bloi\b/i, '12.1.3'],
  [/reefer container|reefer socket|reefer manifest|refrigerated container|\bvgm\b|container|\bcsc\b|bay plan|stack weight|anti.?heel|torsion/i, '12.1.5'],
  [/\bcss\b|\bcsm\b|cargo securing|lashing|crushing|chafing|sweat|broken stowage|cargo plan|hold preparation|steel coil|rolled steel|log ?book/i, '12.1.4'],
  [/car carrier|ro-?ro|vehicle|ramp|car deck|reefer|refrigerat|brine|chilled|frozen|banana/i, '12.1.6'],
  [/chain register|competent person|dock (safety|worker)|stevedore|lifting appliance|loose gear|crane|derrick|cargo gear|proof load|\bswl\b|annealing|wire rope|sling|shackle|guard/i, '12.2.1'],
  [/hatch cover|hatch pontoon|cleat|compression bar|gasket|drain|hatch/i, '12.2.3'],
  [/port watch|deck watch|standing order|night order/i, '12.3.1'],
  [/corrosion|fatigue|bulkhead|stool\b|cracks?\b/i, '13.2'],
  [/loadicator|trim diagram|bending moment|shear(ing)? force|stability|\bgm\b|\bfsc\b|free surface|trim|stress|\badb\b/i, '14.5'],
];


// ---- Second set of rules, tried only when the rules above found nothing (vague and in-between questions). ----
export const RULES_EXTRA = [
  [/heavy ?lift|heavy spare|dimensions of opening/i, '12.1.2'],
  [/lim[i]?ted (and|&)? ?(expected|excepted)|cargo compatibility/i, '14.1.1'],
  [/3-?degree rule|can spot test|imsnc|imsbc ?am|sequential method/i, '14.1.2'],
  [/ballast tank inspection/i, '13.2'],
  [/\bfse\b|free surface/i, '14.5'],
  [/high vapou?r pressure|vapou?r entering|pv as secondary|alarms as primary/i, '14.2.3'],
  [/\btrs\b|polar water|last cargo|statutory requirements|types of cargo carried|type of cargo in bulk|what will you check daily|will you stop cargo operation|when do we clean|what precautions to take while cargo operations|precautions will you take during the above voyage/i, 'OFF'],
  [/ammonia|li-?ion batter|ca?l+ss? ?\d|^classes$|limit?ed (and|&)? ?(expected|excepted)|limited qty|tank ?tainer/i, '14.1.1'],
  [/angle of lo+l|reasons? for angle|\bwindage\b|no software present|interaction between/i, '14.5'],
  [/q-?h curve/i, '14.2.1'],
  [/fla?m+a?b\w*l\w* diagram|flamabil|flammab/i, '14.2.1'],
  [/shipping (bill|documents?)|cargo related docs|mate.?s rec[ie]+pt|tri.?party|cargo discrepancy/i, '12.1.3'],
  [/refer(rer)?\b|types of refer/i, '12.1.6'],
  [/prestow|pre-stow|moment you got cargo information|separation methods/i, '12.1.4'],
  [/calculate cargo|cargo calculation|plan to load to max|cargo figure|even keel|sw .*fw|density to other|what will happen to the drafts|how will you do cargo/i, '14.4.1'],
  [/naptha|napht\w+|npatha|py[a-z]*ph?oric|ph?yr?o?ph?oric|pyhorpor|flame arrestor|high velocity valve|mast ?riser|differential pressure|\bcbt\b|\bsbt\b|back ?flow|measure the gas|to measure|void spaces gas|swe chest|accomodation ac|manifold during disch|stopp?ing discharg|ship side loading|loading\/discharging rate|primary and secondary|high gas temp|positive pressure|1400mm|discharg(e|ing) plan|can you load more than 98|i\.?g\.? system|hazzards|how to stop discharging|oil coming|liquid spray/i, '14.2.3'],
  [/putref|putrif|cargo shifted|what if they shift/i, 'OFF'],
  [/green light|port bow|\bpd v\/?l|towing|\bgps\b|navtex|foundering|\beca\b|\bseca\b|\bcii\b|fuel oil|ms (act|rules)|official record book|dry ?dock|\bsts\b|annex 6|cattle|coswp|harmonization|permit to work|unseaworth|disabled ship|fund convention|\bclc\b|indem|pi club|insurance|vetting|pillet/i, 'OFF'],
  [/group abc|groups? of cargo|cargo groups?|groups? a,? ?b,? ?c/i, '14.1.2'],
  [/\bsf ?(&|and) ?bm|\bsf\/?bm|shear|max sf|sf curve|bending|lodicator|loadicator|stress/i, '14.5'],
  [/gr?ain shift|gain shift/i, '14.1.3'],
  [/sss?cl\b|ss?scl|isg?ot|issgot|ship.?shore/i, '14.2.2'],
  [/\bcorrections? and their names|all the corrections/i, '14.4.1'],
  [/cubic to barrels|barrels|oil cargo calculation|loss of cargo|cargo loss|terminal says|cargo quantity difference|cargo (qty|quantity) difference|4 cargo figure|ship and shore figures|compare ship|measurement cargo|\bv correction/i, '14.4.2'],
  [/ballast water/i, 'OFF'],
  [/deballast|ballasting|heavy w(x|eather)/i, '14.5'],
  [/\bgas (ships?|cargo|carrier|cargoes)|types? of gas|containment|survival capabilit|sig+tto|bleve|roll ?over|intercooler|\bic code|molar|propane|ammonia|\bgcu\b|gas combustion|\bmarv\b|reliquef/i, '14.2.6/14.2.7'],
  [/certificate of fitness|\bcofr?\b|sulf?uric|sulphuric|caustic|\bph\b|aromatic|mercap\w*|\bp and a\b|form b\b|phosphoric|palm oil|ulsd|cat(egory)? ?x|annex ?-?2|form a\b|\bmhb\b|specially suitable|persistent floaters?|info from chapter 17|cargo contaminat/i, '14.2.4'],
  [/class ?\d|packing group|compatibility ?groups?|comapatability|stowage catag|fire (and|&) spillage|\bems\b|\bmfa\b|dgl|dangerous goods list|limited (and|&)? ?(excepted|expected) quantit|excepted quantit|\bdoc\b|solas (ch(apter|\.)?|ch) ?(7|vii|6 ?& ?7)|chapter 7|gas cylinders|mixed stowage|\be0\b|\bp112\b|\bahm\b|segrag/i, '14.1.1'],
  [/\bnop\b|\blop\b|\bnor\b|note off protest|cargo claim|\bclaims?\b|\bp ?& ?i\b|paramount|shipping list|seaway bill|bills? of lading|mate.?s receipt|shipper|manifest|documents? required|supporting docs|port of refuge|biparty|triparty/i, '12.1.3'],
  [/bay ?plan|bay row tier|\bteu\b|tare weight|\bctu\b|check digit|container/i, '12.1.5'],
  [/ro ?ro|reffer|refer cargo|reefer|part ?flow|car carrier|\bcars?\b|vehicle/i, '12.1.6'],
  [/maintenance|condemn|breaking strength|\bswl\b|lifeboat falls?/i, '12.2.2'],
  [/dock (labou?r|workers?)|lifting gears?|loose lifting|cargo handling gear|\bwire\b|girding/i, '12.2.1'],
  [/steel plates?|stowage plan|cargo plan|broken stowage|\bbs\b|capacity plan|standardi[sz]ed|saucering|bundel?ing|bundling|securing methods?|lashing|prepare ship for loading|loading plan|sequence of loading|load on top|hold (preparation|cleaning)/i, '12.1.4'],
  [/plan the pour|\bpour\b|soy?a?bean|wood ?pulp|\bpulp\b|wood chip|cement|heavy dens|high des|\bores?\b|\bgoa\b|sulphur|sulfur|smoldering|liquie|liquif|high cube|\bsf\b|\bld\b|load ?density|stowage factor|categor(y|ies) [abc]|examples? (for|of) a,?b,?c|group b|heeling moments?|wet cargo|\bcan test\b|imsbs|iron|50000|5 holds|b-?100|chap(ter)? 12 reg|alternate hold|\bdust\b/i, '14.1.2'],
  [/taking over cargo watch|cargo watch|duty (officer|off)|pre discharge instructions|instructions to duty|what specific instructions/i, '12.3.1'],
  [/cavitation|pressure surge|pumps?\b|reference temp|flash ?point|viscosity|\blel\b|\buel\b|critical (dilution|period|instant)/i, '14.2.1'],
  [/topping off|stripping|educ?ting|expansion joint|spool piece|steam (line|on deck|coil)|check valve|\bslops?\b|pressure sensors?|sea ?chest|cargo oil pump|\bcop\b|deck ?seal|primary ventilation|surface ventilation|parcel|grades?|change of cargo|tank (cleaning|washing)|wash water|oil spill|oil record|hoses?\b|manifold pressure|wind criteria|settling|comingling|commingling|inhalation|crew member|p\/?room|pump ?room|man ent[er]+y|o2 content|\bco\b increasing|gas (sampling|measuring|detector|meter)|multi gas|portable gas|calibrate|contact with cargo|hot work|statistic accumulator|static accum|volume 3|crew reported|7 bar|tank hydraulic|product carrier|piping arrangement|air ?lock|\bvef\b|\bwidas\b|h2s|prepare .* loading|how to load|how will (you )?load|you have everything cargo|load your vessel|loading and topping|loading a cargo/i, '14.2.3'],
];

// ---- Questions that are not on the syllabus but could still be asked: tagged OFF ("Off-syllabus"). ----
export const RULES_OFF = [
  [/fishing|passage plan|\btss\b|fire|foam|ocimf|\bsire\b|load ?lines?|loading line|freeboard|tropical|seasonal zones?|inverted triangle|deck ?line|livestock|moor|anchor|ground tackle|pivot point|weak link|collision|colreg|rule 19|dredging|polar code|\bmlc\b|welfare|wages|rpcl|\bism\b|human factors?|\bstcw\b|master.?s responsibilit|garbage|bunker|docking|interim certificate|survey|lifeboat|aground|\bukc\b|trainer|shipboard training|singapore to|vancouver|weekly meeting|\bsolas\b|marpol|damage assumption|shell expansion|strengthening member|stealer|long bar|locomotive|paint|declivity|ship(s)? sailed|last (ship|vessel|company)|type of (ship|vessel)s?|types? of ships? sailed|started with|what type of vessels|introduction, company|which type of vessel|cargo carrying capacity|syllabus of fun|what is code, why diff|latest ms notice|ms notice|duties as second mate|certificate (validity|issued)|loading line certificate|cat x/i, 'OFF'],
];

export const tag = (text) => {
  for (const group of [RULES, RULES_EXTRA, RULES_OFF]) for (const [re, code] of group) if (re.test(text)) return code;
  return null;
};

// Side remarks written by the people who recalled their exams (not questions). They are kept in the
// database but switched off, and listed in data/dropped-remarks.txt so nothing disappears unseen.
// Always a remark: dates, exam centres, surveyor names.
const NOISE = [
  /^rapid fire|^introduction,? |^then he asked|^asked (the )?(types?|creteria)|^and what all gases|^test to determine the same/i,
  /^[\d.:/\-\s()]+$/, /^\d{1,2}[.:/]\d/, /\bmmd\b/i,
  /^(external|internal|externak)\b|^(sk das|js singh|jb singh|bs rao|nitin mukesh|capt\.? ?\w+\.*$|mr\.? \w+$)/i,
];
// Narrative about the exam. Kept if the line is clearly a question (has "?" or "#") or starts with a topic and carries a syllabus tag.
const NARRATIVE = /\b(he|she) (said|asked|told|wanted|was|denied|saying|picks|lectured)\b|\bi (said|told|explained|couldn|didn|mistak|joined)\b|\basked me\b|\btold me\b|\bcan'?t (recall|remember|recollect|answer)|\bcannot recall|\bcan not recall|\bdont remember|\bdon.t remember|\byaad nai|\bkuch\b|\bnahi\b|\bjawab\b|\bkya\b|\bhota hai\b|\bdnt knw|\bdidn.t know|\bi didn.t\b/i;
// Opening words of fragments: only counted when no topic rule matched.
const WEAK = [
  /^(he|she|they|i|i'm|i've|my|we|but|then|and|asked|wanted|only|few|some|many|more|just|ques|rapid|handed|link|attempt|fn|fun|f ?\d|function|for fun|questions not|started|start the|at this point|cross|master should|may be|bill - |pawan|picks a topic|also|tell me most concern|nop\.?$|i think|up to here)\b/i,
  /^\(/,
  /^(how many parts|if (not|yes) |reason for your sequence|what is cb|function2 -first|cross question|in case of failure|he asked why|how to update adp)/i,
  /^(action\.?|how many types\??|test to determine the same|how do (u|you) reduce it|if (yes|not)\b|difference between them|when are they issued|where you will find the information|which manual to refer|how will\.?$|how do you control its|when it gets published|where to check sbc|testing requirement|continuation of|told him not|told to logout|cargoes carried\.\.\.|after introduction|asked what vessel|vsls sailed|what is the most important period|which vol contains|how to calculate cargo$)/i,
  /^(where (is it|it is|it)\b|how (is it|it will|do you reduce it)\b|how many\??$|if yes\b|where you will find on ship|what is the use\b|where is it maximum|which is better|why not more|what was\b|can test$|how many parts|8 ohasare|b-100ships)/i,
];
export const isRemark = (text, hasTag = false) => {
  const t = text.trim(), hasQ = /\?/.test(t) || t.startsWith('#');
  if (t.length < 6 || NOISE.some(re => re.test(t))) return true;
  if (NARRATIVE.test(t) && !hasQ && (!hasTag || (/^(he|she|i|they|but)\b/i.test(t) && t.length < 60))) return true;
  return !hasTag && !hasQ && WEAK.some(re => re.test(t));
};
