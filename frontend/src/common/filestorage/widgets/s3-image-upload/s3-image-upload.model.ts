export interface S3ImageUploadInputs {
  file: File;
}

export interface S3ImageUploadOutputs {
  option: 'apply' | 'as-is' | 'cancel';
  file?: Blob | null;
}