# WEBMediTrack
Application web de suivi de l’observance thérapeutique et de gestion du stock de médicaments

# Technologies prévues
Frontend : React
Backend : Laravel
Base de données : MySQL
Conception des interfaces : Figma

# Objectif
Faciliter le suivi des prises médicamenteuses, l’organisation des traitements, la gestion du stock et la supervision des alertes par les personnes autorisées.

# Livrables
Cahier des charges
Maquettes desktop et mobile
Modèle conceptuel de données (MCD)
Application web et documentation finale

## Creation de la base de donnees:
run command create a new migration that adds 4 columns to the existing users table : php artisan make:migration add_meditrack_fields_to_users_table --table=users 
- output:   INFO  Migration [C:\Users\Admin\OneDrive\Documents\WEBMediTrack\Backend\database\migrations\2026_11_19_211252_add_meditrack_fields_to_users_table.php] created successfully.

after we opened the new file created and replaced its content w the new code qui ajoute les colonnes specifiques a lapp

then run command ##php artisan migrate

## table care-relationships
command: php artisan make:migration create_care_relationships_table

## table supervisor: create_supervisor_assignments_table 
same thing