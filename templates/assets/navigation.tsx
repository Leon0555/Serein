// Render <Browse /> inside your project's SereinProvider.
import { useState } from 'react'
import { Breadcrumbs, Pagination, TreeList } from '@serein/ui'

const library = { id: 'root', label: '资料库' }
const brand = { id: 'brand', label: '品牌' }
const names = ['标识', '字标', '封面']

export default function Browse() {
  const [folder, select] = useState(brand.id)
  const [page, setPage] = useState(1)
  const inBrand = folder === brand.id
  const navigate = (id: string) => {
    if (id !== folder) {
      select(id)
      setPage(1)
    }
  }
  const size = 2
  const files = inBrand ? names : []
  const item = (part: typeof library) => ({
    ...part, isSelected: part.id === folder, onClick: () => navigate(part.id),
  })
  return <>
    <TreeList aria-label="目录" items={[{
      ...item(library), isExpanded: true, children: [item(brand)],
    }]}/>
    <Breadcrumbs items={inBrand ? [library, brand] : [library]} onNavigate={navigate}/>
    {files.length === 0 ? <p>此目录为空</p> : <>
      <ul>{files.slice((page - 1) * size, page * size).map(name => <li key={name}>{name}</li>)}</ul>
      <Pagination label="文件分页" page={page} pageSize={size} totalItems={files.length} onChange={setPage}/>
    </>}
  </>
}
