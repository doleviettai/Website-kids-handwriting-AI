package com.example.backend.controller;

import com.example.backend.dto.ExtendedLearningDtos.*;
import com.example.backend.service.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController @RequiredArgsConstructor @RequestMapping("/api/learning")
public class ExtendedLearningController {
    private final NumberLearningCatalog numbers;
    private final ExtendedLearningService learning;
    private final VietnameseQuestionFactory vietnamese;
    private final ReadingActivityService activity;
    @GetMapping("/numbers") public NumberCatalog numbers(@RequestParam(defaultValue="3-4") String ageBand){return numbers.catalog(ageBand);}
    @GetMapping("/vietnamese") public VietnameseCatalog vietnamese(){return vietnamese.catalog();}
    @GetMapping("/students/{id}/preferences") public Preferences preferences(@AuthenticationPrincipal Jwt jwt,@PathVariable long id){return learning.preferences(uid(jwt),id);}
    @PutMapping("/students/{id}/preferences") public Preferences preferences(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@Valid @RequestBody Preferences input){return learning.preferences(uid(jwt),id,input);}
    @PostMapping("/sessions") public Session create(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody CreateSession input){return learning.create(uid(jwt),input);}
    @GetMapping("/sessions/{id}") public Session detail(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){return learning.detail(uid(jwt),id);}
    @PostMapping("/sessions/{id}/answers") public Session answer(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody Answer input){return learning.answer(uid(jwt),id,input);}
    @PostMapping("/sessions/{id}/reveal") public Session reveal(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody Reveal input){return learning.reveal(uid(jwt),id,input);}
    @PostMapping("/students/{id}/activity") public com.example.backend.dto.ReadingDtos.ActivityResult activity(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@Valid @RequestBody com.example.backend.dto.ReadingDtos.ActivityEvent input){return activity.record(uid(jwt),id,input);}
    @GetMapping("/students/{id}/summary") public Summary summary(@AuthenticationPrincipal Jwt jwt,@PathVariable long id){return learning.summary(uid(jwt),id);}
    @GetMapping("/students/{id}/history") public History history(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@RequestParam(defaultValue="0") int page){return learning.history(uid(jwt),id,page);}
    private long uid(Jwt jwt){return Long.parseLong(jwt.getSubject());}
}
