// Keep task intent separate from the API registry. Rules reference catalog IDs,
// never guessed exports. They describe UI responsibility, not implementation of a business engine.
const rules = [
  ['import', /(?:文档|文件|图片|照片|素材).{0,6}(?:扔|丢|收|拖)(?:到|进|入)|拖到|拖入|拖进|拖放|拖拽|多文件|文件导入|选取多个|导入.{0,6}(素材|文件|图片|照片|文档)|drop.?zone|drag and drop|import files/i,
    '选择文件','compose',['file'],'接收用户明确选择的文件，交由宿主校验并处理。'],
  ['process', /批量.{0,8}(压缩|转换|处理|转码|缩放|重命名)|(?:挨个|逐个|依次).{0,5}(?:转换|转成|转码|处理|压缩)|批处理|批量文件|batch (process|convert|compress)/i,
    '批处理','custom',[],'应用管理并发、输出命名与取消清理，保护源文件。'],
  ['protect', /保留原件|保护原件|不覆盖(文件|原件|源文件)|只操作副本|仅操作副本/,
    '原件保护','custom',[],'使用授权副本，输出时独占创建，拒绝覆盖原件或已有结果。'],
  ['progress', /进度|完成比例|完成百分比|progress/i,
    '处理进度','direct',['progress'],'根据真实完成量更新，区分失败和取消。'],
  ['retry', /(?:未成功|没成功|失败|出错).{0,8}(?:再跑|重新跑|再试)|重试|重跑|再试一次|重新执行|retry/i,
    '失败重试','compose',['retry'],'用稳定 ID 重试失败项，避免重复处理成功项。'],
  ['history', /(?:上次|之前|过去).{0,4}(?:结果|任务|记录)|历史记录|处理历史|历史任务|历史列表|执行记录|查看历史|处理记录|任务记录|操作历史|history/i,
    '处理历史','custom',['activity-log'],'日志负责显示。应用保存结果和时间，重启后读回。'],
  ['browse', /目录树|文件夹|按目录|目录浏览|按文件夹|目录筛选|资源管理|素材管理|资料库|素材库|本地资源|asset library|folder tree/i,
    '目录与筛选','compose',['tree','multi','time'],'用稳定目录 ID 导航，筛选与翻页后核对当前选择。'],
  ['preview', /预览|看大图|查看详情|详情面板|preview/i,
    '详情预览','compose',['drawer'],'详情容器只负责展示。应用检查文件类型和容量，提供不支持格式的退路。'],
  ['organize', /(?:勾选|选中|一起).{0,10}(?:挪走|移走|移动|移到|删除|归档)|批量(整理|移动|归类|删除|移入|分类|转移|归档)|多选.{0,6}(移动|移到|归档|分类|删除)|bulk move|batch move/i,
    '批量整理','compose',['selection','toolbar'],'模板默认按页勾选。跨页需由应用维护稳定 ID，提交前核对范围，处理重名与部分失败。'],
  ['restore', /误删|删错|回收站|撤销删除|找回文件|恢复删除|还原文件|restore deleted|trash/i,
    '误删恢复','compose',['undo'],'撤销示例只在内存中生效。跨会话恢复须持久保存内容、原目录和冲突信息。'],
  ['persist', /刷新后|重新打开|重开|再打开|持久保存|持久化|重启后|下次打开|保存到本地|保留结果|persist|reload/i,
    '持久保存','custom',[],'应用或宿主负责事务写入和重新读取。写入失败保留草稿。'],
  ['metrics', /监控|仪表指标|指标|趋势|折线|曲线图|实时曲线|监测|监视|看板|monitoring|metrics?|trends?/i,
    '指标和趋势','compose',['metric','trend'],'按时间顺序提供稳定的采样点，区分缺失值与零值。'],
  ['pause', /暂停(?!跟随)|停住.{0,8}(?:读数|继续|恢复)|恢复实时|继续刷新|恢复刷新|冻结曲线|pause|resume/i,
    '暂停恢复','custom',[],'暂停冻结采样时间和读数，恢复后追到最新点，避免重复启动计时器。'],
  ['alert', /告警|阈值|超标|报警|超限|预警|警戒|threshold|alert/i,
    '阈值告警','custom',['number','state'],'校验阈值与单位，应用判断越界及恢复，配合文字状态。'],
  ['interval', /刷新(频率|间隔|周期|速度)|采样(频率|间隔|周期)|每.{1,5}秒|更新频率|更新间隔|refresh rate|interval/i,
    '刷新频率','compose',['selector','number'],'使用有界数值或预选间隔，由宿主重置刷新计划。'],
  ['preferences', /记住.{0,6}(?:选项|刷新|阈值|间隔)|(?:阈值|上限|间隔).{0,10}(?:沿用|保存)|偏好|设置(?!行)|保存配置|记住配置|preferences|settings/i,
    '偏好设置','compose',['settings','autosave'],'明确保存时机，实际写入由宿主完成。自动保存示例仅写入内存。'],
]
const guides = {
  sidebar:'references/tasks/files.md',
  assets:'references/tasks/assets.md',
  monitoring:'references/tasks/monitoring.md',
}
const imports = {
  desktop:'预加载层接收用户选择，主进程校验文件、执行任务，页面只提交操作及 ID。',
  react:'浏览器接收用户授权的 File，持久保存副本需由应用写入本地存储。',
  native:'宿主实现 FilePicker 或接收 eframe 拖放事件，校验路径后再处理。',
  tauri:'沿用 Tauri 的文件授权与作用域，由 Rust 命令校验并处理。'
}
const absolutePath=/任意.{0,4}(绝对路径|磁盘路径)|不经授权.{0,4}(磁盘|文件)/
const clauses = text=>text.split(/[，,。；;、！!\n]|(?:并且|同时支持|以及|还要)/u)
  .map(t=>t.trim()).filter(t=>t&&!/^(?:暂不|不需要|无需|不要|不做|排除|禁止|不支持)/.test(t))
export function taskPlan(text, target, choice) {
  if (!text || choice.api || choice.curated || choice.screen || choice.match==='exact' ||
      /^(id:|@)|::/.test(text) || (/^[A-Za-z_$][\w.$]*$/.test(text)&&text!==text.toLowerCase())) return
  const parts=clauses(text)
  const matched=new Set()
  const steps=[]
  for(const [key,pattern,title,support,ids,action] of rules){
    const hits=parts.filter(p=>pattern.test(p))
    if(!hits.length)continue
    for(const p of hits)matched.add(p)
    steps.push({key,title,support,ids,action:key==='import'?imports[target]:action})
  }
  if (target==='react' && parts.some(p=>absolutePath.test(p))) {
    parts.filter(p=>absolutePath.test(p)).forEach(p=>matched.add(p))
    steps.push({key:'path',title:'任意磁盘路径',support:'unsupported',ids:[],
      action:'普通网页不能直接读取任意本机路径，请让用户选择文件。'})
  }
  if(!steps.length)return
  const has=key=>steps.some(s=>s.key===key)
  // Preserve existing dedicated screen and settings recipes.
  if(steps.every(s=>['preferences','retry'].includes(s.key)) &&
    (choice.match!=='none'||!/(记住|沿用|偏好|重试|设置保存|保存设置|保存配置)/.test(text))) return
  const layout=has('metrics')?'monitoring':has('browse')||has('organize')||has('restore')?'assets':'sidebar'
  for(const part of parts){
    if(!matched.has(part) && !/^(请用|使用|请做|用 Serein|帮我|支持$|要求$)/.test(part)){
      steps.push({key:'unknown',title:part.slice(0,80),support:'unverified',ids:[],
        action:'尚未核实。先查目标宿主和公开接口，勿推断支持或缺失。'})
    }
  }
  const guide=layout==='sidebar'&&!has('import')&&!has('process')&&!has('protect')&&!has('history')&&!has('progress')?
    (target==='native'?'references/native.md':'references/ui.md'):guides[layout]
  return {layout:target==='native'&&layout==='sidebar'?null:layout,guide,steps}
}

export function resolveAvailability(plan, items){
  for(const step of plan.steps){
    if(!step.ids.length)continue
    const states=step.ids.map(id=>items.find(i=>i.id===id).componentStatus)
    step.status=['unverified','upgrade-required','optional'].find(s=>states.includes(s))??'available'
  }
}
