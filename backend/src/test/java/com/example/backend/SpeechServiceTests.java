package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import com.example.backend.exception.ApiException;
import com.example.backend.service.SpeechService;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.*;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.ObjectMapper;

/** Local HTTP boundary fixtures, never used as application ASR results. */
class SpeechServiceTests {
    HttpServer server;SpeechService service;
    AtomicInteger status=new AtomicInteger(200),hits=new AtomicInteger();
    AtomicReference<String> body=new AtomicReference<>(),requestBody=new AtomicReference<>();
    @BeforeEach void start() throws Exception {
        server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/speech/transcribe",exchange->{
            hits.incrementAndGet();requestBody.set(new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            byte[] bytes=body.get().getBytes(StandardCharsets.UTF_8);exchange.getResponseHeaders().set("Content-Type","application/json");exchange.sendResponseHeaders(status.get(),bytes.length);exchange.getResponseBody().write(bytes);exchange.close();
        });server.start();
        service=new SpeechService(new ObjectMapper(),"http://127.0.0.1:"+server.getAddress().getPort());
    }
    @AfterEach void stop(){server.stop(0);}
    @Test void forwardsAudioAsMultipartAndValidatesTypedResult() {
        body.set("{\"status\":\"success\",\"transcript\":\"mèo\",\"language\":\"vi\",\"durationSeconds\":1,\"processingTimeMs\":20,\"inferenceTimeMs\":10,\"model\":\"phowhisper-test\",\"modelSha256\":\""+"a".repeat(64)+"\"}");
        assertThat(service.transcribe(audio("audio/wav")).transcript()).isEqualTo("mèo");
        assertThat(requestBody.get()).contains("name=\"file\"","Content-Type: audio/wav","audio-fixture");
        assertThat(hits.get()).isEqualTo(1);
    }
    @Test void refusesMalformedResultAndDoesNotExposeInternalErrorBody() {
        body.set("{\"status\":\"success\",\"transcript\":\"mèo\"}");
        assertThatThrownBy(()->service.transcribe(audio("audio/wav"))).isInstanceOf(ApiException.class).hasMessageContaining("chưa hợp lệ");
        status.set(422);body.set("{\"error\":{\"code\":\"INVALID_AUDIO\",\"message\":\"C:/secret/path or secret-token\"}}");
        assertThatThrownBy(()->service.transcribe(audio("audio/wav"))).isInstanceOf(ApiException.class).hasMessageNotContaining("secret").hasMessageContaining("bản ghi");
    }
    @Test void invalidClientMimeAndEmptyFileNeverReachAi() {
        assertThatThrownBy(()->service.transcribe(audio("text/html\r\nInjected: value"))).isInstanceOf(ApiException.class);
        assertThatThrownBy(()->service.transcribe(new MockMultipartFile("file",new byte[0]))).isInstanceOf(ApiException.class);
        assertThat(hits.get()).isZero();
    }
    @Test void busyRemainsDistinctFromUnavailableAndInternalBodyIsHidden() {
        status.set(503);body.set("{\"error\":{\"code\":\"SPEECH_BUSY\",\"message\":\"internal/private/path\"}}");
        assertThatThrownBy(()->service.transcribe(audio("audio/wav")))
            .isInstanceOf(com.example.backend.exception.SpeechApiException.class)
            .hasMessageNotContaining("internal").hasMessageContaining("đợi");
        body.set("{\"error\":{\"code\":\"SPEECH_MODEL_UNAVAILABLE\"}}");
        assertThatThrownBy(()->service.transcribe(audio("audio/wav")))
            .isInstanceOf(ApiException.class).isNotInstanceOf(com.example.backend.exception.SpeechApiException.class);
    }
    private MockMultipartFile audio(String mime){return new MockMultipartFile("file","unsafe\"\r\nname.wav",mime,"audio-fixture".getBytes(StandardCharsets.UTF_8));}
}
