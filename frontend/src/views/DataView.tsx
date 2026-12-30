import { Icon } from '../components/ui/Icon'
import { useRef } from 'react'
import { SectionHead } from '../components/SectionHead'
import { Tag } from '../components/ui/Tag'
import { useAppStore } from '../store/useAppStore'
import { Button, Divider } from '@mui/material'
import { askConfirm } from '../store/useConfirmStore'

/** 数据与连接：仅超级管理员可见 */
export function DataView() {
  const lessons = useAppStore((s) => s.data.lessons)
  const bookings = useAppStore((s) => s.data.bookings)
  const rackets = useAppStore((s) => s.data.rackets)
  const skills = useAppStore((s) => s.data.skills)
  const families = useAppStore((s) => s.data.families)
  const online = useAppStore((s) => s.online)
  const lastError = useAppStore((s) => s.lastError)
  const dbInfo = useAppStore((s) => s.dbInfo)
  const countsText = useAppStore((s) => s.countsText)
  const openModal = useAppStore((s) => s.openModal)
  const exportJSON = useAppStore((s) => s.exportJSON)
  const importJSON = useAppStore((s) => s.importJSON)
  const loadDemo = useAppStore((s) => s.loadDemo)
  const clearAll = useAppStore((s) => s.clearAll)
  const removeFamily = useAppStore((s) => s.removeFamily)

  const fileRef = useRef<HTMLInputElement>(null)

  const stats: Array<[string, number]> = [
    ['课程', lessons.length],
    ['场地', bookings.length],
    ['装备', rackets.length],
    ['大类', skills.length],
  ]

  const onLoadDemo = async () => {
    if (!(await askConfirm('载入演示数据会覆盖数据库中的课程与场地记录，确定继续吗？', { title: '确认操作', destructive: true }))) return
    await loadDemo()
  }

  const onClearAll = async () => {
    if (!(await askConfirm('将清空数据库中的全部课程与场地记录（动作库保留），且不可恢复。确定继续吗？', { title: '确认操作', destructive: true }))) return
    if (!(await askConfirm('再确认一次：建议先导出备份。真的要清空吗？', { title: '确认操作', destructive: true }))) return
    await clearAll()
  }

  const onDeleteFamily = async (id: string, name: string) => {
    if (!(await askConfirm(`删除「${name}」会同时删除它的成员和全部记录，且不可恢复。确定继续吗？`, { title: '确认操作', destructive: true }))) return
    await removeFamily(id)
  }

  return (
    <section className="view">
      <SectionHead view="data" />

      <div className="data-grid">
        <div className="panel">
          <div className="panel-head">
            <h3><Icon name="database" size={19} />数据库状态</h3>
            <span className={`badge${online ? '' : ' err'}`}>{online ? '已连接 · PostgreSQL' : '未连接'}</span>
          </div>

          <div className={`connection-box ${online ? 'ok' : 'err'}`}>
            {online ? (
              <>
                <b><Icon name="check-circle" size={15} />连接正常</b> · {dbInfo || 'PostgreSQL'}
                <br />
                {countsText}
                <br />
                课程、场地与动作全部直接读写数据库，浏览器不留副本。
              </>
            ) : (
              <>
                <b><Icon name="wifi-off" size={15} />连接失败</b> · {lastError || '尚未连接'}
                <br />
                请在项目目录执行 <code>go run .</code> 启动后端；数据库连接已在后端配置好，页面无需设置。
              </>
            )}
          </div>

          <Divider />

          <div className="field">
            <label>数据流向</label>
            <p className="hint" style={{ margin: 0 }}>
              页面 → <code>Go REST API</code> → <code>PostgreSQL 18</code>。数据库连接已在后端{' '}
              <code>.env</code> 中配置完成，页面无需任何设置；新增、编辑、删除、导入、清空全部即时落库。
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3><Icon name="hard-drive" size={19} />备份与维护</h3>
          </div>

          <div className="field">
            <label>导出 / 导入</label>
            <p className="hint">把数据库里的内容导出成 JSON 备份；导入会用备份覆盖数据库。</p>
            <div className="btn-row">
              <Button startIcon={<Icon name="download" />} variant="outlined" onClick={() => exportJSON()}>
                导出 JSON
              </Button>
              <Button startIcon={<Icon name="upload" />} variant="outlined" onClick={() => fileRef.current?.click()}>
                导入 JSON
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) importJSON(f)
                  e.target.value = ''
                }}
              />
            </div>
          </div>

          <Divider />

          <div className="field">
            <label>数据库当前记录</label>
            <div className="mini-stats">
              {stats.map(([k, v]) => (
                <div className="mini-stat" key={k}>
                  <b>{v}</b>
                  <span>{k}</span>
                </div>
              ))}
            </div>
          </div>

          <Divider />

          <div className="field danger-zone">
            <label>清空与演示</label>
            <div className="btn-row">
              <Button startIcon={<Icon name="play-circle" />} variant="outlined" onClick={onLoadDemo}>
                写入演示数据
              </Button>
              <Button startIcon={<Icon name="trash-2" />} variant="outlined" color="error" onClick={onClearAll}>
                清空课程与场地
              </Button>
            </div>
            <p className="hint">清空会删除数据库中的课程与场地（动作库保留），不可恢复，请先导出备份。</p>
          </div>
        </div>
      </div>

      <div id="adminPanel">
        <div className="panel">
          <div className="panel-head">
            <h3><Icon name="users" size={19} />家庭与成员</h3>
            <Button startIcon={<Icon name="home" />} variant="outlined" size="small" onClick={() => openModal({ kind: 'family' })}>
              新建家庭
            </Button>
          </div>

          <div className="family-list">
            {families.length === 0 ? (
              <p className="hint" style={{ margin: 0 }}>
                还没有家庭，先新建一个家庭，再往里添加成员。
              </p>
            ) : (
              families.map((f) => (
                <div className="family-row" key={f.id}>
                  <div className="family-main">
                    <b>{f.name}</b>
                    <span className="family-meta">{f.members || 0} 位成员</span>
                  </div>
                  <div className="family-ops">
                    <Button startIcon={<Icon name="user-plus" />} variant="outlined" size="small" onClick={() => openModal({ kind: 'member', familyId: f.id })} >
                      添加成员
                    </Button>
                    <Button startIcon={<Icon name="users" />} variant="outlined" size="small" onClick={() => openModal({ kind: 'members', familyId: f.id, familyName: f.name }) } >
                      查看成员
                    </Button>
                    <Button startIcon={<Icon name="trash-2" />} variant="outlined" size="small" color="error" onClick={() => onDeleteFamily(f.id, f.name)} >
                      删除
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <p className="hint" style={{ margin: '10px 0 12px' }}>
            超级管理员不属于任何家庭，默认看到全部家庭的明细；在上方下拉里选中某个家庭可以只看那一家。普通成员登录后只能看到自己的记录与所在家庭的合计花费。
          </p>

          <div className="btn-row">
            <Button startIcon={<Icon name="key" />} variant="outlined" size="small" onClick={() => openModal({ kind: 'password' })}>
              修改我的密码
            </Button>
          </div>
        </div>
      </div>

      <div className="panel backend-note">
        <div className="panel-head">
          <h3><Icon name="link" size={19} />后端连接说明</h3>
          <Tag>GO · POSTGRESQL</Tag>
        </div>
        <ol className="steps">
          <li>
            在 PostgreSQL 中建一个数据库，例如 <code>CREATE DATABASE tennis_journal;</code>
          </li>
          <li>
            数据库连接串已写入项目根目录的 <code>.env</code>（<code>DATABASE_URL</code>），换机器时按新环境修改这一处即可。
          </li>
          <li>
            在项目目录执行 <code>go mod tidy &amp;&amp; go run .</code>，服务自动建表、初始化技术大类并监听{' '}
            <code>:8080</code>。
          </li>
          <li>
            只读连通性测试：<code>go run . -ping</code>；连通性 + 自动建表自检：<code>go run . -check</code>。
          </li>
          <li>
            打开 <code>http://localhost:8080</code> 即可，页面与 API 同源，无需任何配置。
          </li>
        </ol>
        <p className="hint">
          接口：<code>/api/health</code>、<code>/api/state</code>（整包导入导出），以及 <code>/api/lessons</code>、
          <code>/api/bookings</code>、<code>/api/rackets</code>、<code>/api/skills</code> 的完整增删改查与 <code>/api/hours</code>（设置学时）。
          表结构见 <code>schema.sql</code>。前端是 React 工程，源码在 <code>frontend/</code>，构建产物在 <code>web/dist/</code>。
        </p>
      </div>
    </section>
  )
}
