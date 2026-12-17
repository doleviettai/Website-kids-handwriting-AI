package com.example.backend.service;

import com.example.backend.exception.ApiException;
import com.example.backend.dto.SpeechDtos.*;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;
import java.util.Set;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.ObjectMapper;

@Service
public class SpeechService {
    private static final long MAX_BYTES = 10L * 1024 * 1024;
    private final ObjectMapper json;
    private final String baseUrl;
    private final HttpClient client = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public SpeechService(ObjectMapper json,
            @Value("${app.ai.base-url:http://127.0.0.1:8000}") String baseUrl) {
        this.json = json;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
    }

    public Transcription transcribe(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Bản ghi chưa có dữ liệu. Bé đọc rồi thử lại nhé.");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Bản ghi âm tối đa 10 MiB.");
        }
        try {
            String contentType = file.getContentType() == null ? "" : file.getContentType().split(";", 2)[0].strip().toLowerCase(Locale.ROOT);
            if (!Set.of("audio/wav","audio/x-wav","audio/wave","audio/vnd.wave","audio/flac","audio/x-flac","audio/ogg","application/ogg","audio/webm","video/webm","audio/mp4","audio/m4a","audio/x-m4a","audio/mpeg","audio/mp3").contains(contentType))
                throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE,"Ba mẹ chọn bản ghi WAV, FLAC, Ogg, WebM, MP3 hoặc M4A nhé.");
            byte[] body = multipart(file.getBytes(), safeFilename(file.getOriginalFilename()), contentType);
            var request = HttpRequest.newBuilder(URI.create(baseUrl + "/speech/transcribe"))
                    .timeout(Duration.ofSeconds(100))
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();
            var response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.body().length() > 100_000) throw malformed();
            if (response.statusCode() == 200) {
                Transcription result;
                try { result = json.readValue(response.body(), Transcription.class); }
                catch (Exception ex) { throw malformed(); }
                validate(result);
                return result;
            }
            if (response.statusCode() == 503) {
                String code = "";
                try { code = json.readTree(response.body()).path("error").path("code").asText(); } catch (Exception ignored) {}
                if ("SPEECH_BUSY".equals(code)) throw new com.example.backend.exception.SpeechApiException(
                        "Pip đang nghe một bài đọc khác. Bản ghi của bé vẫn được giữ; mình đợi một chút nhé.");
            }
            if (response.statusCode() == 400 || response.statusCode() == 413
                    || response.statusCode() == 415 || response.statusCode() == 422) {
                String code="";
                try { code=json.readTree(response.body()).path("error").path("code").asText(); } catch(Exception ignored) {}
                String message=switch(code) {
                    case "EMPTY_AUDIO" -> "Bản ghi chưa có âm thanh. Bé đọc rồi thử lại nhé.";
                    case "SILENT_AUDIO","EMPTY_TRANSCRIPT" -> "Chưa nghe rõ lời đọc. Bé đến gần micro rồi thử lại nhé.";
                    case "AUDIO_TOO_LONG" -> "Mỗi lần ghi âm tối đa 30 giây.";
                    case "AUDIO_TOO_SHORT" -> "Bản ghi quá ngắn. Bé đọc rồi thử lại nhé.";
                    case "AUDIO_TOO_LARGE" -> "Bản ghi âm tối đa 10 MiB.";
                    default -> "Không đọc được bản ghi. Bé đọc rõ, tối đa 30 giây rồi thử lại nhé.";
                };
                throw new ApiException(HttpStatus.valueOf(response.statusCode()), message);
            }
            throw unavailable();
        } catch (ApiException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (java.net.http.HttpTimeoutException ex) {
            throw new ApiException(HttpStatus.GATEWAY_TIMEOUT,"Nhận dạng mất nhiều thời gian. Bé thử bản ghi ngắn hơn nhé.");
        } catch (Exception ex) {
            throw unavailable();
        }
    }

    public SpeechHealth health() {
        try {
            var request = HttpRequest.newBuilder(URI.create(baseUrl + "/speech/health"))
                    .timeout(Duration.ofSeconds(5)).GET().build();
            var response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() != 200) throw unavailable();
            if (response.body().length() > 10_000) throw malformed();
            SpeechHealth h = json.readValue(response.body(), SpeechHealth.class);
            if (h == null || !Set.of("ready","unavailable","disabled").contains(h.status()) || h.model()==null || !h.model().matches("[A-Za-z0-9._-]{1,128}")) throw malformed();
            return new SpeechHealth(h.status(), h.model(), 16000, "cuda".equals(h.device())?"cuda":"cpu", h.loadAttempts()==null?0:Math.max(0,h.loadAttempts()), h.error()==null?null:new ErrorDetail("SPEECH_MODEL_UNAVAILABLE", "Dịch vụ đọc chưa sẵn sàng."));
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
            return new SpeechHealth("unavailable", "phowhisper", 16000, "cpu", 0, new ErrorDetail("SPEECH_UNAVAILABLE","Chưa kết nối được dịch vụ đọc."));
        }
    }

    private final String boundary = "----NetXinhSpeech" + UUID.randomUUID().toString().replace("-", "");

    private byte[] multipart(byte[] audio, String filename, String contentType) throws IOException {
        var output = new ByteArrayOutputStream(audio.length + 512);
        write(output, "--" + boundary + "\r\n");
        write(output, "Content-Disposition: form-data; name=\"file\"; filename=\"" + filename + "\"\r\n");
        write(output, "Content-Type: " + contentType + "\r\n\r\n");
        output.write(audio);
        write(output, "\r\n--" + boundary + "--\r\n");
        return output.toByteArray();
    }

    private void write(ByteArrayOutputStream output, String value) throws IOException {
        output.write(value.getBytes(StandardCharsets.UTF_8));
    }

    private String safeFilename(String original) {
        if (original == null || original.isBlank()) return "recording.webm";
        String name = original.replaceAll("[^\\p{L}\\p{N}._-]", "_");
        return name.isBlank() ? "recording.webm" : name.substring(0, Math.min(name.length(), 120));
    }

    private ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "Dịch vụ nhận diện giọng nói chưa sẵn sàng. Bé thử lại sau nhé.");
    }

    public void validate(Transcription r) {
        if(r==null||!"success".equals(r.status())||!"vi".equals(r.language())||r.transcript()==null||r.transcript().isBlank()
                ||r.transcript().length()>4000||r.transcript().codePoints().anyMatch(c->Character.isISOControl(c)&&!Character.isWhitespace(c))
                ||!Double.isFinite(r.durationSeconds())||r.durationSeconds()<0.25||r.durationSeconds()>30
                ||!Double.isFinite(r.processingTimeMs())||r.processingTimeMs()<0||!Double.isFinite(r.inferenceTimeMs())||r.inferenceTimeMs()<0
                ||r.model()==null||!r.model().matches("[A-Za-z0-9._-]{1,128}")||r.modelSha256()==null||!r.modelSha256().matches("[0-9a-fA-F]{64}")) throw malformed();
    }
    private ApiException malformed() { return new ApiException(HttpStatus.BAD_GATEWAY,"Kết quả nhận diện chưa hợp lệ. Bài chưa được lưu; ba mẹ thử lại sau nhé."); }
}
