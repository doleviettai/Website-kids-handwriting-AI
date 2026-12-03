package com.example.backend.service;

import com.example.backend.exception.ApiException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
public class HttpHomeworkAiClient implements HomeworkAiClient {
    private final ObjectMapper json;
    private final String baseUrl;
    private final HttpClient client = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    public HttpHomeworkAiClient(
            ObjectMapper json,
            @Value("${app.ai.base-url:http://127.0.0.1:8000}") String url
    ) {
        this.json = json;
        this.baseUrl = url.replaceAll("/+$", "");
    }

    @Override
    @SuppressWarnings("unchecked")
    public Map<String, Object> gradeHomework(
            List<ImagePart> images,
            String gradeLevel,
            String expectedText,
            String contentMode,
            String essayPrompt
    ) {
        String boundary = "----NetXinhHwBoundary" + UUID.randomUUID().toString().replace("-", "");
        byte[] body = buildMultipart(boundary, images, gradeLevel, expectedText, contentMode, essayPrompt);
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl + "/api/homework/grade"))
                    .timeout(Duration.ofSeconds(120))
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();
            HttpResponse<String> resp = client.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() == 422) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Ảnh bài làm chưa hợp lệ hoặc AI chưa đọc được trang vở.");
            }
            if (resp.statusCode() != 200) {
                throw unavailable();
            }
            return json.readValue(resp.body(), Map.class);
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (Exception e) {
            throw unavailable();
        }
    }

    private byte[] buildMultipart(
            String boundary,
            List<ImagePart> images,
            String gradeLevel,
            String expectedText,
            String contentMode,
            String essayPrompt
    ) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            writeTextField(out, boundary, "grade_level", gradeLevel == null ? "LOP_1" : gradeLevel);
            writeTextField(out, boundary, "content_mode", contentMode == null ? "AUTO" : contentMode);
            if (expectedText != null && !expectedText.isBlank()) {
                writeTextField(out, boundary, "expected_text", expectedText);
            }
            if (essayPrompt != null && !essayPrompt.isBlank()) {
                writeTextField(out, boundary, "essay_prompt", essayPrompt);
            }
            int idx = 1;
            for (ImagePart part : images) {
                String safeName = (part.filename() == null || part.filename().isBlank())
                        ? "page_" + idx + ".jpg"
                        : part.filename().replace("\"", "_");
                String ct = (part.contentType() == null || part.contentType().isBlank())
                        ? "image/jpeg"
                        : part.contentType();
                out.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
                out.write(("Content-Disposition: form-data; name=\"images\"; filename=\"" + safeName + "\"\r\n").getBytes(StandardCharsets.UTF_8));
                out.write(("Content-Type: " + ct + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
                out.write(part.bytes());
                out.write("\r\n".getBytes(StandardCharsets.UTF_8));
                idx++;
            }
            out.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
            return out.toByteArray();
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Không đóng gói được ảnh gửi tới dịch vụ AI.");
        }
    }

    private void writeTextField(ByteArrayOutputStream out, String boundary, String name, String value) throws IOException {
        out.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("Content-Disposition: form-data; name=\"" + name + "\"\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(value.getBytes(StandardCharsets.UTF_8));
        out.write("\r\n".getBytes(StandardCharsets.UTF_8));
    }

    private ApiException unavailable() {
        return new ApiException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Dịch vụ AI chấm bài tập chưa sẵn sàng. Kiểm tra ai-server rồi thử lại nhé."
        );
    }
}
