package com.example.backend.service;

import com.example.backend.dto.ExtendedLearningDtos.*;
import com.example.backend.exception.ApiException;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class NumberLearningCatalog {
    public static final List<String> ACTIVITIES=List.of("COUNT","MATCH","COMPARE","ORDER_ASC","ORDER_DESC","LISTEN","MISSING_NUMBER","ADD","SUB");
    private static final List<String> THEMES=List.of("apple","cat","flower","bag");
    private static final String[] DIGITS={"không","một","hai","ba","bốn","năm","sáu","bảy","tám","chín"};
    private final JdbcTemplate jdbc;
    public NumberLearningCatalog(JdbcTemplate jdbc){this.jdbc=jdbc;}
    public int maximum(String band){return switch(Objects.toString(band,"")){case "3-4"->10;case "5-6"->20;case "6-7"->100;default->throw new ApiException(HttpStatus.BAD_REQUEST,"Ba mẹ chọn nhóm tuổi 3–4, 5–6 hoặc 6–7 nhé.");};}
    public List<String> activities(String band) {
        maximum(band);
        return switch(band){case "3-4"->List.of("COUNT","LISTEN");case "5-6"->List.of("COUNT","LISTEN","MATCH","COMPARE","MISSING_NUMBER");default->ACTIVITIES;};
    }
    public void requireActivity(String band,String activity) {
        if(!activity.equals("DAILY_CHALLENGE")&&!activities(band).contains(activity))throw new ApiException(HttpStatus.BAD_REQUEST,"Hoạt động này chưa thuộc nhóm tuổi đã chọn. Ba mẹ chọn hoạt động phù hợp hoặc điều chỉnh nhóm tuổi nhé.");
    }
    public String illustration(int index){return THEMES.get(Math.floorMod(index,THEMES.size()));}
    public NumberCatalog catalog(String band) {
        int maximum=maximum(band);Map<Integer,NumberItem> writing=new HashMap<>();
        jdbc.query("SELECT id,text_value,lesson_id FROM writing_items WHERE item_type='DIGIT'",rs->{
            String text=rs.getString("text_value");if(text.matches("[0-9]")){int n=Integer.parseInt(text);long lesson=rs.getLong("lesson_id");Long lessonId=rs.wasNull()?null:lesson;writing.put(n,new NumberItem("number-"+n,n,text,spoken(n),n,illustration(n),rs.getLong("id"),lessonId));}
        });
        List<NumberItem> items=new ArrayList<>();for(int i=0;i<=maximum;i++)items.add(writing.getOrDefault(i,new NumberItem("number-"+i,i,Integer.toString(i),spoken(i),i,illustration(i),null,null)));
        List<String> available=new ArrayList<>(activities(band));available.add("DAILY_CHALLENGE");
        return new NumberCatalog(band,maximum,items,available);
    }
    public String spoken(int value) {
        if(value<0||value>100)throw new ApiException(HttpStatus.BAD_REQUEST,"Nội dung số hiện từ 0 đến 100.");
        if(value<10)return DIGITS[value];if(value==100)return "một trăm";
        int tens=value/10,units=value%10;String prefix=tens==1?"mười":DIGITS[tens]+" mươi";
        if(units==0)return prefix;
        String end=units==1&&tens>1?"mốt":units==4&&tens>1?"tư":units==5?"lăm":DIGITS[units];
        return prefix+" "+end;
    }
    public int activityMaximum(String band,int difficulty){if(difficulty<1||difficulty>3)throw new ApiException(HttpStatus.BAD_REQUEST,"Độ khó cần từ 1 đến 3.");return Math.min(maximum(band),difficulty==1?10:difficulty==2?20:100);}
}
