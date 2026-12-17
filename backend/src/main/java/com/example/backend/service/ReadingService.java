package com.example.backend.service;

import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.exception.ApiException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service @RequiredArgsConstructor
public class ReadingService {
    private final ReadingCatalog catalog;
    private final ReadingPersistence persistence;
    private final ReadingComparisonService comparison;
    private final SpeechService speech;

    private final java.util.concurrent.ConcurrentHashMap<String,String> inFlight=new java.util.concurrent.ConcurrentHashMap<>();

    public RequestState status(long parentId,long studentId,String requestId) {
        uuid(requestId);
        Attempt saved=persistence.byRequest(parentId,studentId,requestId);
        return new RequestState(saved!=null?"SAVED":inFlight.containsKey(studentId+":"+requestId)?"PENDING":"NOT_FOUND",saved);
    }

    public Attempt submit(long parentId,long studentId,String itemId,String requestId,MultipartFile file) {
        uuid(requestId);persistence.requireOwned(parentId,studentId);Item item=catalog.item(itemId);
        if(file==null||file.isEmpty())throw new ApiException(HttpStatus.BAD_REQUEST,"Bản ghi chưa có âm thanh.");
        if(file.getSize()>10L*1024*1024)throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE,"Bản ghi âm tối đa 10 MiB.");
        String hash;
        try {var digest=MessageDigest.getInstance("SHA-256");digest.update((itemId+"\n"+Objects.toString(file.getContentType(),"")+"\n").getBytes(StandardCharsets.UTF_8));hash=HexFormat.of().formatHex(digest.digest(file.getBytes()));}
        catch(Exception ex){throw new ApiException(HttpStatus.BAD_REQUEST,"Không đọc được bản ghi âm.");}
        Attempt previous=persistence.duplicate(parentId,studentId,requestId,hash);if(previous!=null)return previous;
        String key=studentId+":"+requestId;
        String running=inFlight.putIfAbsent(key,hash);
        if(running!=null) {
            if(!running.equals(hash))throw new ApiException(HttpStatus.CONFLICT,"Mã lượt đang được xử lý cho bản ghi khác.");
            throw new com.example.backend.exception.SpeechApiException("Bài đọc này đang được xử lý. Bản ghi và mã lượt vẫn được giữ.");
        }
        try {
            previous=persistence.duplicate(parentId,studentId,requestId,hash);if(previous!=null)return previous;
            var result=speech.transcribe(file);speech.validate(result);
            return persistence.save(parentId,studentId,requestId,hash,item,result,comparison.compare(item,result.transcript()));
        } finally { inFlight.remove(key,hash); }
    }
    static void uuid(String value) {try{if(value==null||!UUID.fromString(value).toString().equals(value))throw new IllegalArgumentException();}catch(IllegalArgumentException ex){throw new ApiException(HttpStatus.BAD_REQUEST,"Mã lượt học chưa hợp lệ. Ba mẹ tải lại trang nhé.");}}
}
