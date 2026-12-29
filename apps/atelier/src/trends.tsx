import {useMemo} from 'react'
import {TrendChart, type TrendProps} from '@serein/charts'
import '@serein/charts/styles.css'
import {useSerein} from '@serein/ui'
import sample from '../../../examples/fixtures/requests.json'

export default function Trends(){
  const {t}=useSerein()
  const series=useMemo<TrendProps['series']>(()=>[
    {id:'process',label:t('处理','Processing'),values:sample.process},
    {id:'sync',label:t('同步','Sync'),values:sample.sync}
  ],[t])
  return <div className="sc-board">
    <TrendChart title={t('请求趋势','Request trends')} times={sample.times} series={series} unit={t('次/分','/min')}
      summary={{
        labels:[t('处理请求','Processing requests'),t('同步请求','Sync requests'),t('目标达成率','Target reached')],
        goal:sample.goal,comparison:t('较上分钟','vs previous min')
      }}/>
  </div>
}
