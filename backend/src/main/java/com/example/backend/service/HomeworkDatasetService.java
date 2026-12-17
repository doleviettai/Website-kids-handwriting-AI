package com.example.backend.service;

import com.example.backend.entity.Classroom;
import com.example.backend.entity.HomeworkSubmissionPage;
import com.example.backend.entity.ReviewBatch;
import com.example.backend.entity.StudentEvaluation;
import com.example.backend.entity.enums.GradingMode;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/**
 * Captures anonymized homework images and teacher ground-truth labels whenever a teacher saves
 * grades, producing a ready-to-train dataset under `uploads/homework-dataset/` and ZIP export.
 */
@Service
public class HomeworkDatasetService {
    private static final Logger log = LoggerFactory.getLogger(HomeworkDatasetService.class);
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

    private final Path rootDir;
    private final HomeworkStorageService storage;
    private final ObjectMapper json;
    private final Object ioLock = new Object();

    public HomeworkDatasetService(
            @Value("${app.uploads.dataset-dir:./uploads/homework-dataset}") String dir,
            HomeworkStorageService storage,
            ObjectMapper json) {
        this.rootDir = Path.of(dir).toAbsolutePath().normalize();
        this.storage = storage;
        this.json = json;
    }

    public record DatasetSummary(
            int totalSamples,
            int manualSamples,
            int reviewedAiSamples,
            int totalImages,
            String datasetDir) {}

    public void captureTeacherGradedSample(
            StudentEvaluation ev,
            List<HomeworkSubmissionPage> pageEntities,
            Map<String, Object> aiReference) {
        if (ev == null || ev.getId() == null || pageEntities == null || pageEntities.isEmpty()) {
            return;
        }
        if (ev.getScore() == null && ev.getRating() == null) {
            return;
        }
        synchronized (ioLock) {
            try {
                Path imagesDir = rootDir.resolve("images");
                Path labelsDir = rootDir.resolve("labels");
                Files.createDirectories(imagesDir);
                Files.createDirectories(labelsDir);

                String sampleId = "eval_" + ev.getId();
                deleteExistingSampleImages(imagesDir, sampleId);

                List<Map<String, Object>> imageEntries = new ArrayList<>();
                for (HomeworkSubmissionPage p : pageEntities) {
                    byte[] bytes = storage.load(p.getStoragePath());
                    String ext = "image/png".equalsIgnoreCase(p.getContentType()) ? "png" : "jpg";
                    String filename = sampleId + "_p" + p.getPageNumber() + "." + ext;
                    Files.write(imagesDir.resolve(filename), bytes,
                            StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING);
                    Map<String, Object> imgMeta = new LinkedHashMap<>();
                    imgMeta.put("page_number", p.getPageNumber());
                    imgMeta.put("file", "images/" + filename);
                    imgMeta.put("content_type", p.getContentType());
                    imageEntries.add(imgMeta);
                }

                ReviewBatch batch = ev.getBatch();
                Classroom classroom = batch.getClassroom();
                String source = ev.getGradingMode() == GradingMode.MANUAL
                        ? "TEACHER_MANUAL"
                        : "TEACHER_REVIEWED_AI";

                Map<String, Object> labelObj = new LinkedHashMap<>();
                labelObj.put("score", ev.getScore());
                labelObj.put("rating", ev.getRating() == null ? null : ev.getRating().name());
                labelObj.put("needs_attention", Boolean.TRUE.equals(ev.getNeedsAttention()));
                labelObj.put("teacher_comment", ev.getTeacherComment());

                Map<String, Object> record = new LinkedHashMap<>();
                record.put("sample_id", sampleId);
                record.put("evaluation_id", ev.getId());
                record.put("batch_id", batch.getId());
                record.put("source", source);
                record.put("grade_level", classroom.getGradeLevel() == null ? null : classroom.getGradeLevel().name());
                record.put("subject", batch.getSubject() == null ? null : batch.getSubject().name());
                record.put("prompt_title", batch.getTitle());
                record.put("prompt_description", batch.getDescription());
                record.put("label", labelObj);
                record.put("images", imageEntries);
                if (aiReference != null && !aiReference.isEmpty()) {
                    record.put("ai_reference", aiReference);
                }
                record.put("updated_at", LocalDateTime.now(VN).toString());

                String prettyJson = json.writerWithDefaultPrettyPrinter().writeValueAsString(record);
                Files.writeString(labelsDir.resolve(sampleId + ".json"), prettyJson, StandardCharsets.UTF_8,
                        StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING);

                rebuildJsonl(labelsDir);
            } catch (Exception ex) {
                log.warn("Could not write homework dataset sample for evaluation={}: {}", ev.getId(), ex.getMessage());
            }
        }
    }

    public DatasetSummary summary() {
        synchronized (ioLock) {
            List<Map<String, Object>> records = loadAllRecords();
            int manual = 0;
            int reviewedAi = 0;
            int images = 0;
            for (Map<String, Object> r : records) {
                Object src = r.get("source");
                if ("TEACHER_MANUAL".equals(src)) manual++;
                else reviewedAi++;
                if (r.get("images") instanceof List<?> list) {
                    images += list.size();
                }
            }
            return new DatasetSummary(records.size(), manual, reviewedAi, images, rootDir.toString());
        }
    }

    public byte[] exportZipBytes() {
        synchronized (ioLock) {
            List<Map<String, Object>> records = loadAllRecords();
            Path imagesDir = rootDir.resolve("images");
            Path labelsDir = rootDir.resolve("labels");
            try (ByteArrayOutputStream baos = new ByteArrayOutputStream();
                 ZipOutputStream zos = new ZipOutputStream(baos, StandardCharsets.UTF_8)) {

                StringBuilder jsonl = new StringBuilder();
                StringBuilder csv = new StringBuilder();
                csv.append('\uFEFF');
                csv.append("sample_id,source,grade_level,subject,score,rating,needs_attention,image_files,teacher_comment,updated_at\r\n");

                for (Map<String, Object> r : records) {
                    String sampleId = String.valueOf(r.getOrDefault("sample_id", ""));
                    Path labelFile = labelsDir.resolve(sampleId + ".json");
                    if (Files.isRegularFile(labelFile)) {
                        addZipEntry(zos, "labels/" + sampleId + ".json", Files.readAllBytes(labelFile));
                    }
                    jsonl.append(json.writeValueAsString(r)).append('\n');

                    List<String> imgPaths = new ArrayList<>();
                    if (r.get("images") instanceof List<?> list) {
                        for (Object item : list) {
                            if (item instanceof Map<?, ?> m && m.get("file") != null) {
                                String rel = String.valueOf(m.get("file"));
                                imgPaths.add(rel);
                                String fname = Path.of(rel).getFileName().toString();
                                Path imgFile = imagesDir.resolve(fname);
                                if (Files.isRegularFile(imgFile)) {
                                    addZipEntry(zos, "images/" + fname, Files.readAllBytes(imgFile));
                                }
                            }
                        }
                    }

                    @SuppressWarnings("unchecked")
                    Map<String, Object> lbl = r.get("label") instanceof Map<?, ?> m
                            ? (Map<String, Object>) m
                            : Map.of();
                    csv.append(csvCell(sampleId)).append(',')
                            .append(csvCell(r.get("source"))).append(',')
                            .append(csvCell(r.get("grade_level"))).append(',')
                            .append(csvCell(r.get("subject"))).append(',')
                            .append(csvCell(lbl.get("score"))).append(',')
                            .append(csvCell(lbl.get("rating"))).append(',')
                            .append(csvCell(lbl.get("needs_attention"))).append(',')
                            .append(csvCell(String.join(";", imgPaths))).append(',')
                            .append(csvCell(lbl.get("teacher_comment"))).append(',')
                            .append(csvCell(r.get("updated_at"))).append("\r\n");
                }

                addZipEntry(zos, "labels.jsonl", jsonl.toString().getBytes(StandardCharsets.UTF_8));
                addZipEntry(zos, "labels.csv", csv.toString().getBytes(StandardCharsets.UTF_8));
                zos.finish();
                return baos.toByteArray();
            } catch (IOException ex) {
                throw new IllegalStateException("Không thể đóng gói file ZIP dataset.", ex);
            }
        }
    }

    public void removeSampleQuietly(long evaluationId) {
        synchronized (ioLock) {
            try {
                String sampleId = "eval_" + evaluationId;
                Path labelsDir = rootDir.resolve("labels");
                Path imagesDir = rootDir.resolve("images");
                Files.deleteIfExists(labelsDir.resolve(sampleId + ".json"));
                deleteExistingSampleImages(imagesDir, sampleId);
                if (Files.isDirectory(labelsDir)) {
                    rebuildJsonl(labelsDir);
                }
            } catch (Exception ignored) {
                /* Best-effort cleanup. */
            }
        }
    }

    private void deleteExistingSampleImages(Path imagesDir, String sampleId) throws IOException {
        if (!Files.isDirectory(imagesDir)) return;
        String prefix = sampleId + "_p";
        try (var stream = Files.list(imagesDir)) {
            for (Path p : stream.toList()) {
                if (p.getFileName().toString().startsWith(prefix)) {
                    Files.deleteIfExists(p);
                }
            }
        }
    }

    private void rebuildJsonl(Path labelsDir) throws IOException {
        List<Map<String, Object>> records = loadAllRecords();
        StringBuilder sb = new StringBuilder();
        for (Map<String, Object> r : records) {
            sb.append(json.writeValueAsString(r)).append('\n');
        }
        Files.writeString(rootDir.resolve("labels.jsonl"), sb.toString(), StandardCharsets.UTF_8,
                StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING);
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> loadAllRecords() {
        Path labelsDir = rootDir.resolve("labels");
        if (!Files.isDirectory(labelsDir)) return List.of();
        List<Map<String, Object>> out = new ArrayList<>();
        try (var stream = Files.list(labelsDir)) {
            List<Path> files = stream
                    .filter(p -> p.getFileName().toString().endsWith(".json"))
                    .sorted(Comparator.comparing(p -> p.getFileName().toString()))
                    .toList();
            for (Path f : files) {
                try {
                    out.add(json.readValue(Files.readString(f, StandardCharsets.UTF_8), Map.class));
                } catch (Exception ignored) {
                    /* Skip malformed file. */
                }
            }
        } catch (IOException ignored) {
            /* Return collected records. */
        }
        return out;
    }

    private void addZipEntry(ZipOutputStream zos, String name, byte[] content) throws IOException {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(content);
        zos.closeEntry();
    }

    private String csvCell(Object val) {
        if (val == null) return "";
        String s = String.valueOf(val);
        if (s.contains(",") || s.contains("\"") || s.contains("\n") || s.contains("\r")) {
            return "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}
