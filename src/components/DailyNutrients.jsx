import { useAccountData } from '../lib/accountData.jsx'
import { mealTotals, micronutrients } from '../lib/meals.js'
import { nutritionStatus } from '../lib/nutrition.js'

const number = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 3 })

export default function DailyNutrients({ entries }) {
  const { profile } = useAccountData()
  const compare = nutritionStatus(profile) !== 'restricted'
  const totals = mealTotals(entries, micronutrients)
  return <details className="card daily-nutrients">
    <summary>Vitamins and minerals</summary>
    {!entries.length ? <p>Log a food to see this day’s vitamins and minerals.</p> : <>
      {compare && <p className="muted small">Percentages use general U.S. food-label references. Individual needs vary. <a href="https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels" target="_blank" rel="noreferrer">FDA Daily Values</a></p>}
      <table><thead><tr><th scope="col">Nutrient</th><th scope="col">Logged</th>{compare && <th scope="col">Daily Value</th>}</tr></thead>
        <tbody>{micronutrients.map(({ label, unit, dailyValue }, i) => {
          const { total, missing } = totals[i]
          const known = missing < entries.length
          return <tr key={label}><th scope="row">{label}</th><td>{known ? number.format(total) + ' ' + unit : 'Unknown'}
            {known && missing > 0 && <small>Partial · {entries.length - missing}/{entries.length} items</small>}</td>
            {compare && <td>{known ? number.format(100 * total / dailyValue) + '%' : '—'}<small>of {number.format(dailyValue)} {unit}</small></td>}</tr>
        })}</tbody>
      </table>
    </>}
  </details>
}
