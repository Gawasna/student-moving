import React from 'react';
import { Input as AntdInput, InputProps as AntdInputProps } from 'antd';
import { TextAreaProps as AntdTextAreaProps } from 'antd/es/input';

export interface InputProps extends AntdInputProps {}

export const Input: React.FC<InputProps> = (props) => {
  return <AntdInput {...props} />;
};

export interface TextAreaProps extends AntdTextAreaProps {}

export const TextArea: React.FC<TextAreaProps> = (props) => {
  return <AntdInput.TextArea {...props} />;
};
