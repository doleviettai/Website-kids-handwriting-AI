package com.example.backend.service;

import com.example.backend.dto.ExtendedLearningDtos.*;
import java.util.*;
import org.springframework.stereotype.Service;

/** Server creates the exercise and keeps its answer in the private stored plan. */
@Service
public class NumberQuestionFactory {
    private final NumberLearningCatalog numbers;
    public NumberQuestionFactory(NumberLearningCatalog numbers){this.numbers=numbers;}
    public record Round(String itemKey,Question question,String expectedAnswer,List<String> expectedOrder,List<Pair> expectedPairs) {}
    public record Plan(List<Round> rounds) {}
    public Plan create(String type,String ageBand,int difficulty,Random random) {
        numbers.requireActivity(ageBand,type);
        int max=numbers.activityMaximum(ageBand,difficulty);List<Round> rounds=new ArrayList<>();
        List<String> daily=switch(ageBand){case "3-4"->List.of("COUNT","LISTEN","COUNT","LISTEN","COUNT");case "5-6"->List.of("COUNT","LISTEN","MATCH","COMPARE","MISSING_NUMBER");default->List.of("COUNT","COMPARE","ORDER_ASC","MISSING_NUMBER","ADD");};
        for(int i=0;i<5;i++) {
            String activity=type.equals("DAILY_CHALLENGE")?daily.get(i):type;
            rounds.add(round(activity,i,max,difficulty,random));
        }
        return new Plan(rounds);
    }
    private Round round(String type,int index,int max,int difficulty,Random random) {
        int target=random.nextInt(max+1);String expected=Integer.toString(target),itemKey="number-"+target;
        String illustration=numbers.illustration(index);
        String prompt="",audio=null,operator=null,expression=null;Integer quantity=null;
        List<Integer> values=List.of();List<Choice> choices=List.of(),left=List.of(),right=List.of();
        List<String> ordered=List.of();List<Pair> pairs=List.of();
        switch(type) {
            case "COUNT" -> {prompt="Bé đếm có bao nhiêu hình nhé!";quantity=target;choices=choices(target,max,difficulty+2,random);}
            case "LISTEN" -> {prompt="Nghe tên số rồi chọn nhé!";audio=numbers.spoken(target);choices=choices(target,max,difficulty+2,random);}
            case "COMPARE" -> {
                int other=random.nextInt(max+1);values=List.of(target,other);expected=target<other?"<":target>other?">":"=";
                prompt="Bé chọn dấu lớn hơn, nhỏ hơn hoặc bằng nhé!";choices=List.of(new Choice("<","<","bé hơn",null,null),new Choice("=","=","bằng",null,null),new Choice(">",">","lớn hơn",null,null));
                itemKey="compare-"+target+"-"+other;
            }
            case "ORDER_ASC","ORDER_DESC" -> {
                var set=new LinkedHashSet<Integer>();while(set.size()<difficulty+2)set.add(random.nextInt(max+1));
                values=new ArrayList<>(set);Collections.shuffle(values,random);var sorted=new ArrayList<>(values);sorted.sort(type.equals("ORDER_ASC")?Comparator.naturalOrder():Comparator.reverseOrder());
                ordered=sorted.stream().map(n->"number-"+n).toList();prompt=type.equals("ORDER_ASC")?"Xếp các số từ bé đến lớn nhé!":"Xếp các số từ lớn đến bé nhé!";
                choices=values.stream().map(this::numberChoice).toList();expected="";itemKey=type.toLowerCase(Locale.ROOT);
            }
            case "MATCH" -> {
                var set=new LinkedHashSet<Integer>();while(set.size()<Math.min(4,difficulty+1))set.add(random.nextInt(max+1));
                List<Choice> l=new ArrayList<>(),r=new ArrayList<>();List<Pair> p=new ArrayList<>();
                for(int n:set){l.add(new Choice("quantity-"+n,"",null,illustration,n));r.add(numberChoice(n));p.add(new Pair("quantity-"+n,"number-"+n));}
                Collections.shuffle(r,random);left=l;right=r;pairs=p;prompt="Nối mỗi nhóm hình với số tương ứng nhé!";expected="";itemKey="match-quantities";
            }
            case "MISSING_NUMBER" -> {
                int start=random.nextInt(max-1),missing=random.nextInt(3);var sequence=new ArrayList<Integer>(List.of(start,start+1,start+2));
                target=sequence.get(missing);sequence.set(missing,null);values=sequence;expected=Integer.toString(target);itemKey="number-"+target;
                prompt="Tìm số còn thiếu trong dãy nhé!";choices=choices(target,max,difficulty+2,random);
            }
            case "ADD","SUB" -> {
                int limit=difficulty==1?5:10;int a=random.nextInt(limit+1),b=random.nextInt(type.equals("ADD")?limit-a+1:a+1);
                target=type.equals("ADD")?a+b:a-b;operator=type.equals("ADD")?"+":"−";expression=a+" "+operator+" "+b+" = ?";
                values=List.of(a,b);expected=Integer.toString(target);itemKey="number-"+target;
                prompt=type.equals("ADD")?"Bé thêm vào rồi đếm tất cả nhé!":"Bé bớt đi rồi đếm phần còn lại nhé!";choices=choices(target,10,difficulty+2,random);
            }
            default -> throw new IllegalArgumentException("Unsupported number activity");
        }
        return new Round(itemKey,new Question(index,type,prompt,audio,illustration,quantity,values,operator,expression,List.of(),null,choices,null,left,right,List.of()),expected,ordered,pairs);
    }
    private Choice numberChoice(int n){return new Choice("number-"+n,Integer.toString(n),numbers.spoken(n),null,n);}
    private List<Choice> choices(int target,int max,int count,Random random) {
        Set<Integer> options=new LinkedHashSet<>();options.add(target);while(options.size()<Math.min(count,max+1))options.add(random.nextInt(max+1));
        List<Choice> values=new ArrayList<>(options.stream().map(this::numberChoice).toList());Collections.shuffle(values,random);return values;
    }
}
