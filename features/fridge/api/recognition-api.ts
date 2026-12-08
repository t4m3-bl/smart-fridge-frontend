import { requestJsonWithAuthRetry, type AuthRequestHelpers } from "@/shared/api/http-client";
import {
  putProductImage,
  type ProductImageContentType,
  type ProductImageUploadTargetDto,
} from "./fridge-api";

const RECOGNITION_TIMEOUT_MS = 45_000;

export interface RecognitionImageUploadOperation {
  operationId: string;
  contentType: ProductImageContentType;
}

export interface RecognitionImageBatchResponseDto {
  uploads: ProductImageUploadTargetDto[];
}

export interface ProductRecognitionDto {
  name: string;
  category: string;
  production_date: string;
  expiry_date: string;
  productionDate?: string;
  expiryDate?: string;
}

export function prepareRecognitionImageUploads(
  helpers: AuthRequestHelpers,
  operations: RecognitionImageUploadOperation[],
): Promise<RecognitionImageBatchResponseDto> {
  return requestJsonWithAuthRetry<RecognitionImageBatchResponseDto>(
    "/recognition/images/batch",
    { method: "POST", body: { operations } },
    helpers,
  );
}

export function recognizeProduct(
  helpers: AuthRequestHelpers,
  imageKeys: string[],
): Promise<ProductRecognitionDto> {
  return requestJsonWithAuthRetry<ProductRecognitionDto>(
    "/recognition/recognize",
    {
      method: "POST",
      body: { imageKeys },
      timeoutMs: RECOGNITION_TIMEOUT_MS,
    },
    helpers,
  );
}

export async function putRecognitionImage(
  target: ProductImageUploadTargetDto,
  body: Blob,
): Promise<void> {
  await putProductImage(target, body);
}
