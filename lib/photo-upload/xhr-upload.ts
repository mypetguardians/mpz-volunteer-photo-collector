export type ByteProgress = {
  loaded: number;
  total: number;
};

type ApiResult = {
  ok?: boolean;
  error?: string;
};

export function postJsonWithUploadProgress<T>(
  url: string,
  body: unknown,
  onProgress?: (progress: ByteProgress) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.setRequestHeader("content-type", "application/json");

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress?.({ loaded: event.loaded, total: event.total });
      }
    };
    request.onerror = () => {
      reject(new Error("네트워크 연결을 확인해 주세요."));
    };
    request.onload = () => {
      let result: T & ApiResult;

      try {
        result = JSON.parse(request.responseText) as T & ApiResult;
      } catch {
        reject(new Error("업로드 서버의 응답을 확인하지 못했습니다."));
        return;
      }

      if (
        request.status < 200 ||
        request.status >= 300 ||
        result.ok === false
      ) {
        reject(new Error(result.error || "업로드 요청에 실패했습니다."));
        return;
      }

      resolve(result);
    };

    request.send(JSON.stringify(body));
  });
}
