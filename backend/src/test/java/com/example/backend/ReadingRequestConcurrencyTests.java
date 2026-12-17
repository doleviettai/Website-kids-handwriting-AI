package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.dto.SpeechDtos.Transcription;
import com.example.backend.exception.SpeechApiException;
import com.example.backend.service.*;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class ReadingRequestConcurrencyTests {
    @Test void simultaneousRetriesRunSpeechOnceAndExposePending() throws Exception {
        var catalog=mock(ReadingCatalog.class);var persistence=mock(ReadingPersistence.class);var speech=mock(SpeechService.class);
        var item=new Item("cat","animals","WORD","mèo",null,"mèo","cat",List.of("mèo"),1,null);
        when(catalog.item("cat")).thenReturn(item);
        var comparison=new ReadingComparisonService();
        var service=new ReadingService(catalog,persistence,comparison,speech);
        var entered=new CountDownLatch(1);var release=new CountDownLatch(1);
        when(speech.transcribe(any())).thenAnswer(call->{
            entered.countDown();assertThat(release.await(10,TimeUnit.SECONDS)).isTrue();
            return new Transcription("success","mèo","vi",1,10,9,"local","a".repeat(64));
        });
        when(persistence.save(anyLong(),anyLong(),anyString(),anyString(),any(),any(),any())).thenReturn(
            new Attempt(1,2,"cat","mèo","mèo",comparison.compare(item,"mèo"),1,10,"local",LocalDateTime.now(),"saved"));
        String id=UUID.randomUUID().toString();
        var file=new MockMultipartFile("file","a.wav","audio/wav",new byte[]{1});
        var executor=Executors.newSingleThreadExecutor();
        try {
            var first=executor.submit(()->service.submit(1,2,"cat",id,file));
            assertThat(entered.await(5,TimeUnit.SECONDS)).isTrue();
            assertThat(service.status(1,2,id).status()).isEqualTo("PENDING");
            assertThatThrownBy(()->service.submit(1,2,"cat",id,file)).isInstanceOf(SpeechApiException.class);
            release.countDown();assertThat(first.get(10,TimeUnit.SECONDS).id()).isEqualTo(1);
            verify(speech,times(1)).transcribe(any());
            assertThat(service.status(1,2,id).status()).isEqualTo("NOT_FOUND"); // mock DB deliberately has no persisted rows
        } finally { release.countDown();executor.shutdownNow(); }
    }
}
