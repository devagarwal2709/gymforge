import { useId, useState } from 'react'
import { allergyOptionKey, allergyTokens } from '../lib/dietPlan.js'

export function ChoiceList({label,options,value,onChange,help,searchable=false}) {
  const [query,setQuery]=useState('')
  const helpId = useId()
  const key = searchable ? allergyOptionKey : text => text
  const selected = searchable ? allergyTokens(value || '') : (value || '').split(',').map(item => item.trim()).filter(Boolean)
  const selectedKeys = new Set(selected.map(key))
  const searchKey = key(query)
  const choices = [...new Set([...selectedKeys, ...options.filter(item => key(item).includes(searchKey)).map(key)])]
  return <fieldset className="card profile-picker" aria-describedby={help ? helpId : undefined}><legend>{label}</legend>
    {help && <p className="muted profile-picker-help" id={helpId}>{help}</p>}
    {searchable && <label>Search allergies<input type="search" className="search-input" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
    <div className="profile-options">{choices.map(item=><label key={item}><input type="checkbox" checked={selectedKeys.has(item)}
      onChange={e=>onChange((e.target.checked ? [...selected,item] : selected.filter(v=>key(v)!==item)).join(', '))}/>
      <span className={searchable ? 'allergy-option' : undefined}>{item}</span></label>)}</div>
    {searchable && searchKey && !choices.includes(searchKey) &&
      <button type="button" className="btn-ghost" disabled={(value?.length || 0)+query.length+2>500 || allergyTokens(query).length !== 1 || allergyTokens(query)[0] !== query.trim()} onClick={()=>{
        onChange([...selected,query.trim()].join(', '));setQuery('')
      }}>Add “{query.trim()}”</button>}
  </fieldset>
}

export function HeightField({value,onChange,required,error}) {
  const errorId = useId()
  const validation = error ? { 'aria-invalid': true, 'aria-describedby': errorId, 'data-invalid-target': '' } : {}
  const [unit,setUnit]=useState('cm')
  const [feet,setFeet]=useState('')
  const [inches,setInches]=useState('')
  function switchUnit(next) {
    if(next==='ft'){
      const total=value ? Math.round(Number(value)/2.54*100)/100 : null
      setFeet(total===null?'':String(Math.floor(total/12)))
      setInches(total===null?'':String(Number((total%12).toFixed(2))))
    }
    setUnit(next)
  }
  function update(ft,inch){
    setFeet(ft);setInches(inch)
    onChange(ft===''?'':Number(((Number(ft)*12+Number(inch))*2.54).toFixed(3)))
  }
  return <fieldset className="card"><legend>Height</legend>
    <label>Height unit<select value={unit} onChange={e=>switchUnit(e.target.value)}><option value="cm">Centimetres</option><option value="ft">Feet and inches</option></select></label>
    {unit==='cm'?<label>Centimetres<input {...validation} type="number" required={required} min="80" max="250" step="any" value={value} onChange={e=>onChange(e.target.value)}/></label>:
      <div className="profile-fields"><label>Feet<input {...validation} type="number" required={required} min="2" max="8" value={feet} onChange={e=>update(e.target.value,inches)}/></label>
      <label>Inches<input type="number" min="0" max="11.99" step="0.01" value={inches} onChange={e=>update(feet,e.target.value)}/></label></div>}
    {error && <p id={errorId} className="error" role="alert">{error}</p>}
  </fieldset>
}
