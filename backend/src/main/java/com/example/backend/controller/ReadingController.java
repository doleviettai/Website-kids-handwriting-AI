package com.example.backend.controller;

import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.service.*;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController @RequiredArgsConstructor @RequestMapping("/api/reading")
public class ReadingController {
    private final ReadingCatalog catalog;
    private final ReadingService reading;
    private final ReadingPersistence persistence;
    private final ReadingGameService games;
    private final ReadingActivityService activity;
    @GetMapping("/lessons") public List<Lesson> lessons(){return catalog.lessons();}
    @GetMapping("/lessons/{id}") public Lesson lesson(@PathVariable String id){return catalog.lesson(id);}
    @GetMapping("/items/{id}") public Item item(@PathVariable String id){return catalog.item(id);}
    @PostMapping(value="/attempts",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public Attempt submit(@AuthenticationPrincipal Jwt jwt,@RequestParam long studentId,@RequestParam String itemId,@RequestParam String requestId,@RequestPart("file") MultipartFile file){return reading.submit(uid(jwt),studentId,itemId,requestId,file);}
    @GetMapping("/attempts/{id}") public Attempt attempt(@AuthenticationPrincipal Jwt jwt,@PathVariable long id){return persistence.detail(uid(jwt),id);}
    @GetMapping("/students/{id}/history") public AttemptPage history(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="false") boolean onlyUnmatched){return persistence.history(uid(jwt),id,page,onlyUnmatched);}
    @GetMapping("/students/{id}/requests/{requestId}") public RequestState requestState(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@PathVariable String requestId){return reading.status(uid(jwt),id,requestId);}
    @GetMapping("/students/{id}/summary") public Summary summary(@AuthenticationPrincipal Jwt jwt,@PathVariable long id){return persistence.summary(uid(jwt),id);}
    @PostMapping("/students/{id}/activity") public ActivityResult activity(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@Valid @RequestBody ActivityEvent input){return activity.record(uid(jwt),id,input);}
    @PostMapping("/games") public GameSession createGame(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody CreateGame input){return games.create(uid(jwt),input);}
    @GetMapping("/games/{id}") public GameSession game(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){return games.detail(uid(jwt),id);}
    @PostMapping("/games/{id}/answers") public GameSession answer(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody GameAnswer input){return games.answer(uid(jwt),id,input);}
    private long uid(Jwt jwt){return Long.parseLong(jwt.getSubject());}
}
