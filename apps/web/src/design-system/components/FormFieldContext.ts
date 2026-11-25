import React, { createContext, useContext } from 'react';

export interface FormFieldContextValue {
  inputId: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}

export const FormFieldContext = createContext<FormFieldContextValue | null>(null);

export function useFormFieldContext(): FormFieldContextValue | null {
  return useContext(FormFieldContext);
}

export const FormFieldProvider: React.FC<{
  value: FormFieldContextValue;
  children: React.ReactNode;
}> = ({ value, children }) =>
  React.createElement(FormFieldContext.Provider, { value }, children);
