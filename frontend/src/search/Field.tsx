import { useId, type ReactNode } from 'react'

type ControlProps = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }

type Props = {
    label: string
    errors: string[] | undefined
    children: (control: ControlProps) => ReactNode
}

/** A label, a control and its error messages, connected for screen readers. */
export function Field({ label, errors = [], children }: Props) {
    const id = useId()
    const invalid = errors.length > 0

    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            {children({ id, 'aria-invalid': invalid, 'aria-describedby': invalid ? `${id}-error` : undefined })}
            {invalid && (
                <p className="field-error" id={`${id}-error`}>
                    {errors.join(' ')}
                </p>
            )}
        </div>
    )
}
