import type { Panel } from './api'
import { cx, quietClass, tableClass } from './styles'

export function Panels({ panels }: { panels: Panel[] }) {
  const best = Math.max(...panels.map((panel) => panel.energy), 0)
  if (!best) {
    return <p className={quietClass}>No panel numbers for this day. APsystems only keeps them for a few months.</p>
  }

  // An input far below the best one has no working panel, so it would skew the comparison.
  const isSilent = (panel: Panel) => panel.energy < best * 0.02
  const working = panels.filter((panel) => !isSilent(panel)).map((panel) => panel.energy)
  const median = working.sort((a, b) => a - b)[Math.floor(working.length / 2)]
  const isLow = (panel: Panel) => !isSilent(panel) && panel.energy < median * 0.7
  const inverters = [...new Set(panels.map((panel) => panel.inverter))]

  return (
    <>
      <table className={`${tableClass} mb-3 max-w-4xl`}>
        <thead>
          <tr>
            <th scope="col">Inverter</th>
            <th scope="col">Input</th>
            <th scope="col" colSpan={2}>kWh</th>
          </tr>
        </thead>
        {inverters.map((inverter) => {
          const inputs = panels.filter((panel) => panel.inverter === inverter)
          return (
            <tbody key={inverter}>
              {inputs.map((panel, i) => (
                <tr key={panel.channel} className={cx('max-sm:[&>*]:pr-2', i === 0 && '[&>*]:pt-2')}>
                  {i === 0 && (
                    <th scope="rowgroup" rowSpan={inputs.length} className="align-top max-sm:before:content-['…']">
                      <span className="max-sm:hidden">{inverter.slice(0, -6)}</span>
                      {inverter.slice(-6)}
                    </th>
                  )}
                  <th scope="row">{panel.channel}</th>
                  <td className="w-3/4 text-ink-2 max-sm:w-auto">
                    {isSilent(panel) ? (
                      'No output'
                    ) : (
                      <i className="block h-3.5 rounded-r-[4px] bg-produced transition-[width] duration-500 ease-out-soft" style={{ width: `${(panel.energy / best) * 100}%` }} />
                    )}
                  </td>
                  <td className="pr-0 text-right">
                    {isLow(panel) && 'Low, '}
                    {panel.energy.toFixed(best < 1 ? 3 : 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          )
        })}
      </table>
      {panels.some(isLow) && (
        <p className={quietClass}>Low means at least 30% under the typical panel. Shade or dirt can cause it.</p>
      )}
      {panels.some(isSilent) && (
        <p className={quietClass}>No output is normal if no panel is connected to that input. Otherwise, have it checked.</p>
      )}
    </>
  )
}
