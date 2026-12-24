interface ToggleProps {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

export default function Toggle({ label, checked, disabled, onChange }: ToggleProps) {
  return (
    <label className={`toggle${disabled ? ' disabled' : ''}`}>
      <strong className="toggle-text">{label}</strong>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
    </label>
  )
}
